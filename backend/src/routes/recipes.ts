import { actor, requireActor, requireAdmin, requireMember } from '../middleware/session';
import crypto from "crypto";
import { Request, Response, Router } from "express";
import multer from "multer";
import { getDatabase } from "../db";
import { deleteFromSupabase, uploadToSupabase } from "../utils/supabase";

function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  const ip =
    typeof forwarded === "string"
      ? forwarded.split(",")[0]
      : req.socket.remoteAddress || "";
  if (ip === "::1") return "127.0.0.1";
  if (ip.startsWith("::ffff:")) return ip.substring(7);
  return ip.trim();
}

function computeIpHash(ip: string): string {
  return crypto.createHash("sha256").update(ip).digest("hex");
}

const router = Router();
const db = getDatabase();
const upload = multer({ storage: multer.memoryStorage() });

// Helper function to normalize strings for robust ingredient matching
function normalizeString(str: string): string {
  if (!str) return "";
  return str
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "") // remove spaces
    .replace(/[เแโไไิีึืุูะาำะั็่้๊๋์]/g, (char) => {
      // Normalize common tone marks or vowels that might be missed or typoed
      // Keep vowels but remove tone marks for fuzzy matching if needed,
      // but keeping it simple: just strip spaces and handle specific synonyms.
      return char;
    });
}

const INSTANT_NOODLES = "บะหมี่กึ่งสำเร็จรูป";

function isInstantNoodles(name: string): boolean {
  return /^(?:เส้น)?(?:มาม่า|บะหมี่(?:กึ่ง)?สำเร็จรูป)/u.test(normalizeString(name)) ||
    /^(?:mama\b|instant\s+noodles?\b)/i.test(name.trim());
}

function deduplicateRecipeIngredients(
  ingredients: { name: string; amount: string }[] = [],
): { name: string; amount: string }[] {
  const seen = new Set<string>();

  return ingredients.filter((ingredient) => {
    const name = String(ingredient?.name ?? "")
      .trim()
      .replace(/\s+/g, " ")
      .toLocaleLowerCase();

    const amount = String(ingredient?.amount ?? "")
      .trim()
      .replace(/\s+/g, " ")
      .toLocaleLowerCase();

    if (!name) return false;

    const key = `${name}|${amount}`;
    if (seen.has(key)) return false;

    seen.add(key);
    return true;
  });
}
// Custom synonym mappings for common ingredients (Thai)
const SYNONYMS: Record<string, string[]> = {
  ผักบุ้ง: ["ผักบุ้ง", "ผักบุง", "ผักบุ้งจีน", "ผักบุ้งไทย"],
  หมูสับ: ["หมูสับ", "เนื้อหมูบด", "หมูบด", "หมูเนื้อแดงสับ", "เนื้อหมู"],
  ไข่ไก่: ["ไข่ไก่", "ไข่", "ไข่สด"],
  เต้าหู้หลอด: ["เต้าหู้หลอด", "เต้าหู้", "เต้าหู้ขาว"],
  ผักกาดขาว: ["ผักกาดขาว", "ผักกาด"],
  กระเทียม: ["กระเทียม", "กระเทียมจีน", "กระเทียมไทย"],
  พริกขี้หนู: ["พริกขี้หนู", "พริก", "พริกสด"],
  แซลมอน: ["แซลมอน", "ปลาแซลมอน", "แซลมอนสด", "แซลมอนนอร์เวย์"],
  หอมใหญ่: ["หอมใหญ่", "หัวหอมใหญ่", "หอมหัวใหญ่"],
  ต้นหอม: ["ต้นหอม", "ต้นหอมซอย"],
};

// Check if a recipe ingredient matches a fridge ingredient
function isIngredientMatch(
  recipeIngName: string,
  fridgeIngName: string,
): boolean {
  const normRecipe = normalizeString(recipeIngName);
  const normFridge = normalizeString(fridgeIngName);
  if (!normRecipe || !normFridge) return false;

  // A packaged noodle's flavor is part of its name, not another ingredient.
  const recipeIsInstantNoodles = isInstantNoodles(recipeIngName);
  const fridgeIsInstantNoodles = isInstantNoodles(fridgeIngName);
  if (recipeIsInstantNoodles || fridgeIsInstantNoodles) {
    return recipeIsInstantNoodles && fridgeIsInstantNoodles;
  }

  // 1. Direct contains check
  if (normRecipe.includes(normFridge) || normFridge.includes(normRecipe)) {
    return true;
  }

  // 2. Check synonyms
  for (const [key, list] of Object.entries(SYNONYMS)) {
    // If the recipe ingredient is related to this key
    const isRecipeMatch =
      key.includes(normRecipe) ||
      normRecipe.includes(key) ||
      list.some((s) => normalizeString(s).includes(normRecipe));
    // If the fridge ingredient is related to this key
    const isFridgeMatch =
      key.includes(normFridge) ||
      normFridge.includes(key) ||
      list.some((s) => normalizeString(s).includes(normFridge));

    if (isRecipeMatch && isFridgeMatch) {
      return true;
    }
  }

  // 3. Simple character overlap ratio (Levenshtein/overlap) for minor typos
  const intersection = [...normRecipe].filter((char) =>
    normFridge.includes(char),
  );
  const overlapRatio =
    intersection.length / Math.max(normRecipe.length, normFridge.length);
  if (overlapRatio > 0.7) {
    return true; // Over 70% characters match
  }

  return false;
}

// GET /api/recipes - Get all recipes with match percentages based on fridge
router.get("/", requireActor, async (req: Request, res: Response) => {
  try {
    const userId = actor(res).id;

    // Get all recipes & current user ingredients
    const [recipes, fridgeItems] = await Promise.all([
      db.getRecipes(userId),
      db.getIngredients(userId),
    ]);

    // Calculate match percentages
    const matchedRecipes = recipes.map((recipe) => {
      const recipeIngredients = recipe.ingredients || [];
      if (recipeIngredients.length === 0) {
        return {
          ...recipe,
          matchPercentage: 0,
          matchedIngredients: [],
          missingIngredients: [],
        };
      }

      const matched: string[] = [];
      const missing: string[] = [];

      recipeIngredients.forEach((recipeIng) => {
        // Find if this ingredient is matched in the fridge
        const isFound = fridgeItems.some((fridgeIng) =>
          isIngredientMatch(recipeIng.name, fridgeIng.name),
        );

        if (isFound) {
          matched.push(recipeIng.name);
        } else {
          missing.push(recipeIng.name);
        }
      });

      const matchedCount = matched.length;
      const totalCount = recipeIngredients.length;
      const matchPercentage = Math.round((matchedCount / totalCount) * 100);

      return {
        ...recipe,
        matchPercentage,
        matchedIngredients: matched,
        missingIngredients: missing,
      };
    });

    // Sort: 1st by match percentage (descending), 2nd by favorites
    const sortedRecipes = matchedRecipes.sort((a, b) => {
      if (b.matchPercentage !== a.matchPercentage) {
        return b.matchPercentage - a.matchPercentage;
      }
      return (b.is_favorite ? 1 : 0) - (a.is_favorite ? 1 : 0);
    });

    res.json({ success: true, data: sortedRecipes });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/recipes/favorite - Toggle favorite recipe
router.post("/favorite", requireActor, async (req: Request, res: Response) => {
  try {
    const userId = actor(res).id;
    const { recipeId } = req.body;

    if (!recipeId) {
      return res
        .status(400)
        .json({ success: false, error: "Recipe ID is required" });
    }

    const allowed = (await db.getRecipes(userId)).some(recipe => recipe.id === recipeId);
    if (!allowed) return res.status(404).json({ success: false, error: "Recipe not found" });
    const isFavorite = await db.toggleFavoriteRecipe(userId, recipeId);
    res.json({ success: true, isFavorite });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/recipes - Add a custom recipe
router.post(
  "/",
  requireActor,
  upload.single("image"),
  async (req: Request, res: Response) => {
    try {
      const userId = actor(res).id;
      let { title, prepTime, difficulty, instructions, ingredients } = req.body;

      // Support FormData string serialization for arrays
      if (typeof instructions === "string") {
        try {
          instructions = JSON.parse(instructions);
        } catch (e) {
          return res
            .status(400)
            .json({ success: false, error: "Invalid instructions JSON" });
        }
      }
      if (typeof ingredients === "string") {
        try {
          ingredients = JSON.parse(ingredients);
        } catch (e) {
          return res
            .status(400)
            .json({ success: false, error: "Invalid ingredients JSON" });
        }
      }

      if (
        !title ||
        !instructions ||
        !ingredients ||
        !Array.isArray(instructions) ||
        !Array.isArray(ingredients)
      ) {
        return res.status(400).json({
          success: false,
          error:
            "Title, instructions (array), and ingredients (array of {name, amount}) are required",
        });
      }

      // Upload image to Supabase if provided
      let imageUrl: string | undefined = undefined;
      if (req.file) {
        try {
          imageUrl = await uploadToSupabase(
            req.file.buffer,
            req.file.mimetype,
            req.file.originalname,
            userId,
            title,
          );
        } catch (uploadErr: any) {
          console.error("[Recipe Image Upload Error]", uploadErr.message);
          return res.status(500).json({
            success: false,
            error:
              "ไม่สามารถอัปโหลดรูปภาพไปยังที่เก็บข้อมูลได้: " +
              uploadErr.message,
          });
        }
      } else if (req.body.imageUrl) {
        imageUrl = req.body.imageUrl;
      }

      // เช็คสิทธิ์เพื่อบันทึกเป็นสูตรอาหารสากล
      const isGlobal = actor(res).member?.role === "admin";

      const newRecipe = await db.addCustomRecipe(
        userId,
        title,
        prepTime || "15 mins",
        difficulty || "ง่าย",
        instructions,
        deduplicateRecipeIngredients(ingredients),
        isGlobal,
        imageUrl,
      );

      if (newRecipe && isGlobal) {
        const adminUser = await db.findUserById(userId);
        if (adminUser) {
          await db.addAuditLog(
            adminUser.email,
            "CREATE_RECIPE",
            `สร้างสูตรอาหารส่วนกลาง: ${title}`,
          );
        }
      }

      res.status(201).json({ success: true, data: newRecipe });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  },
);

// PUT /api/recipes/admin/:id/toggle - Toggle recipe active status (Admin only)
router.get("/admin/disabled", requireAdmin, async (req: Request, res: Response) => {
  try {
    const recipes = await db.getDisabledRecipes();
    res.json({ success: true, data: recipes });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put("/admin/:id/toggle", requireAdmin, async (req: Request, res: Response) => {
  try {
    const { isActive } = req.body;
    const recipeId = req.params.id;

    const adminUser = actor(res).member!;
    const allRecipes = await db.getRecipes(adminUser.id);
    const targetRecipe = allRecipes.find((r) => r.id === recipeId);
    const recipeTitle = targetRecipe ? targetRecipe.title : "ไม่ระบุชื่อ";

    const success = await db.setRecipeActiveStatus(recipeId, isActive);

    if (success && adminUser) {
      await db.addAuditLog(
        adminUser.email,
        isActive ? "ACTIVATE_RECIPE" : "DEACTIVATE_RECIPE",
        `${isActive ? "เปิด" : "ปิด"}การใช้งานสูตรอาหาร: ${recipeTitle}`,
      );
    }

    res.json({
      success,
      message: isActive
        ? "เปิดใช้งานสูตรอาหารเรียบร้อยแล้ว"
        : "ปิดใช้งานสูตรอาหารเรียบร้อยแล้ว",
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// PUT /api/recipes/:id - Update recipe (Admin or Owner only)
router.put(
  "/:id",
  requireMember,
  upload.single("image"),
  async (req: Request, res: Response) => {
    try {
      const recipeId = req.params.id;
      const userId = actor(res).id;
      let {
        title,
        prepTime,
        difficulty,
        instructions,
        ingredients,
        deleteImage,
      } = req.body;

      // Support FormData string serialization for arrays
      if (typeof instructions === "string") {
        try {
          instructions = JSON.parse(instructions);
        } catch (e) {
          return res
            .status(400)
            .json({ success: false, error: "Invalid instructions JSON" });
        }
      }
      if (typeof ingredients === "string") {
        try {
          ingredients = JSON.parse(ingredients);
        } catch (e) {
          return res
            .status(400)
            .json({ success: false, error: "Invalid ingredients JSON" });
        }
      }

      if (
        !title ||
        !instructions ||
        !ingredients ||
        !Array.isArray(instructions) ||
        !Array.isArray(ingredients)
      ) {
        return res.status(400).json({
          success: false,
          error:
            "Title, instructions (array), and ingredients (array of {name, amount}) are required",
        });
      }

      const user = actor(res).member!;

      const allRecipes = await db.getRecipes(userId);
      const targetRecipe = allRecipes.find((r) => r.id === recipeId);
      if (!targetRecipe) {
        return res
          .status(404)
          .json({ success: false, error: "Recipe not found or access denied" });
      }

      const isAdmin = user.role === "admin";
      const isOwner = targetRecipe.created_by === userId;

      if (!isAdmin && !isOwner) {
        return res
          .status(403)
          .json({ success: false, error: "ไม่มีสิทธิ์ในการแก้ไขสูตรอาหารนี้" });
      }

      // Handle image updates
      let newImageUrl: string | null | undefined = undefined;

      if (req.file) {
        // User uploaded a new image. Upload to Supabase and delete old image.
        try {
          newImageUrl = await uploadToSupabase(
            req.file.buffer,
            req.file.mimetype,
            req.file.originalname,
            userId,
            title,
          );
          if (targetRecipe.image_url) {
            await deleteFromSupabase(targetRecipe.image_url);
          }
        } catch (uploadErr: any) {
          console.error("[Recipe Image Update Error]", uploadErr.message);
          return res.status(500).json({
            success: false,
            error: "ไม่สามารถอัปโหลดรูปภาพใหม่ได้: " + uploadErr.message,
          });
        }
      } else if (deleteImage === "true" || deleteImage === true) {
        // User explicitly cleared the image. Set to null and delete old image.
        newImageUrl = null;
        if (targetRecipe.image_url) {
          await deleteFromSupabase(targetRecipe.image_url);
        }
      }

      const updatedRecipe = await db.updateCustomRecipe(
        recipeId,
        title,
        prepTime,
        difficulty,
        instructions,
        deduplicateRecipeIngredients(ingredients),
        newImageUrl,
      );

      // Audit log for admin editing global/active recipe
      if (isAdmin && targetRecipe.is_global) {
        await db.addAuditLog(
          user.email,
          "EDIT_RECIPE",
          `แก้ไขสูตรอาหารส่วนกลาง: ${title}`,
        );
      }

      res.json({ success: true, data: updatedRecipe });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  },
);

// DELETE /api/recipes/:id - Delete recipe (Admin or Owner only)
router.delete("/:id", requireMember, async (req: Request, res: Response) => {
  try {
    const userId = actor(res).id;
    const recipeId = req.params.id;

    const user = actor(res).member!;

    const allRecipes = await db.getRecipes(userId);
    const targetRecipe = allRecipes.find((r) => r.id === recipeId);
    if (!targetRecipe) {
      return res
        .status(404)
        .json({ success: false, error: "Recipe not found or access denied" });
    }

    const isAdmin = user.role === "admin";
    const isOwner = targetRecipe.created_by === userId;

    if (!isAdmin && !isOwner) {
      return res
        .status(403)
        .json({ success: false, error: "ไม่มีสิทธิ์ในการลบสูตรอาหารนี้" });
    }

    // Delete image from Supabase Storage if it exists
    if (targetRecipe.image_url) {
      try {
        await deleteFromSupabase(targetRecipe.image_url);
      } catch (err: any) {
        console.error("[Recipe Image Delete Error]", err.message);
      }
    }

    const success = await db.deleteRecipe(recipeId);

    if (success && isAdmin && targetRecipe.is_global) {
      await db.addAuditLog(
        user.email,
        "DELETE_RECIPE",
        `ลบสูตรอาหารส่วนกลางอย่างถาวร: ${targetRecipe.title}`,
      );
    }

    res.json({ success, message: "ลบสูตรอาหารออกจากระบบสำเร็จ" });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/recipes/quick-recommend - Recommended recipes based on near-expiry items
router.get("/quick-recommend", requireActor, async (req: Request, res: Response) => {
  try {
    const userId = actor(res).id;

    // 1. Get all recipes & current user ingredients
    const [recipes, fridgeItems] = await Promise.all([
      db.getRecipes(userId),
      db.getIngredients(userId),
    ]);

    // Expired stock cannot count toward recipe recommendations.
    const availableItems = fridgeItems.filter(
      (item) => item.days_left === undefined || item.days_left >= 0,
    );
    const nearExpiryItems = availableItems.filter(
      (item) => item.days_left !== undefined && item.days_left <= 3,
    );

    if (nearExpiryItems.length === 0) {
      return res.json({ success: true, data: [] });
    }

    // 3. For each recipe, calculate near-expiry match count
    const recommended = recipes.map((recipe) => {
      const recipeIngredients = recipe.ingredients || [];
      if (recipeIngredients.length === 0) {
        return {
          ...recipe,
          nearExpiryMatchCount: 0,
          matchPercentage: 0,
          matchedIngredients: [],
          missingIngredients: [],
        };
      }

      const matched: string[] = [];
      const missing: string[] = [];
      let nearExpiryMatchCount = 0;

      recipeIngredients.forEach((recipeIng) => {
        const matches = (item: (typeof fridgeItems)[number]) =>
          isIngredientMatch(recipeIng.name, item.name);
        if (nearExpiryItems.some(matches)) {
          matched.push(recipeIng.name);
          nearExpiryMatchCount++;
        } else if (availableItems.some(matches)) {
          matched.push(recipeIng.name);
        } else {
          missing.push(recipeIng.name);
        }
      });

      const matchPercentage = Math.round(
        (matched.length / recipeIngredients.length) * 100,
      );

      return {
        ...recipe,
        nearExpiryMatchCount,
        matchPercentage,
        matchedIngredients: matched,
        missingIngredients: missing,
      };
    });

    // 4. Filter: only recipes that match at least one near-expiry ingredient
    const filtered = recommended.filter((r) => r.nearExpiryMatchCount > 0);

    // 5. Sort: 1st by nearExpiryMatchCount (descending), 2nd by matchPercentage (descending)
    const sorted = filtered.sort((a, b) => {
      if (b.nearExpiryMatchCount !== a.nearExpiryMatchCount) {
        return b.nearExpiryMatchCount - a.nearExpiryMatchCount;
      }
      return b.matchPercentage - a.matchPercentage;
    });

    res.json({ success: true, data: sorted });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Helper function to call Gemini API with retry
async function callGemini(
  prompt: string,
  apiKey: string,
  model: string = "gemini-2.5-flash",
  retries = 3,
  delay = 500,
): Promise<any> {
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json" },
          }),
        },
      );

      if (response.status === 429 || response.status === 503) {
        if (i === retries - 1)
          throw new Error(`Gemini status ${response.status}`);
        await new Promise((resolve) => setTimeout(resolve, delay));
        delay *= 2;
        continue;
      }

      if (!response.ok) throw new Error(`Gemini error: ${response.status}`);
      return await response.json();
    } catch (err: any) {
      if (i === retries - 1) throw err;
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay *= 2;
    }
  }
}

// POST /api/recipes/ai-quick-recommend - Generate a custom recipe using expiring items using Gemini AI
router.post("/ai-quick-recommend", requireMember, async (req: Request, res: Response) => {
  const userId = actor(res).id;
  const { ingredientNames } = req.body;

  if (
    !Array.isArray(ingredientNames) ||
    ingredientNames.length === 0 ||
    ingredientNames.some((name) => typeof name !== "string" || !name.trim())
  ) {
    return res.status(400).json({
      success: false,
      error: "ต้องระบุรายการวัตถุดิบใกล้หมดอายุอย่างน้อย 1 รายการ",
    });
  }

  const priorityIngredients = ingredientNames.map((value: string) => {
    const name = value.trim();
    if (!isInstantNoodles(name)) return { name, ingredientType: name };

    const flavor = name.match(/รส(?:ชาติ)?\s*([^（(]+)/u)?.[1].trim();
    return { name, ingredientType: INSTANT_NOODLES, flavor };
  });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(400).json({
      success: false,
      error:
        "ขออภัย ระบบไม่สามารถเชื่อมต่อ AI ได้เนื่องจากไม่ได้กำหนด API Key (GEMINI_API_KEY is not configured)",
    });
  }

  try {
    const user = actor(res).member!;
    if (user.is_banned) {
      return res.status(403).json({
        success: false,
        error: "บัญชีผู้ใช้งานของคุณถูกระงับการใช้งานชั่วคราว",
      });
    }

    // Check daily AI usage quota (Limit: 5 requests per day)
    const DAILY_AI_LIMIT = 5;
    const ipAddress = getClientIp(req);
    const ipHash = computeIpHash(ipAddress);

    // 1. Check limit by IP Hash (prevent switching accounts)
    const todayUsageByIp = await db.getAiUsageCountByIpHash(ipHash);
    if (todayUsageByIp >= DAILY_AI_LIMIT) {
      await db.addAuditLog(
        "system@fridgemate.com",
        "SUSPICIOUS_AI_USAGE_IP",
        `คำขอ AI Chef ถูกปฏิเสธเนื่องจากเครือข่ายใช้โควตาประจำวันครบแล้ว: IP Hash ${ipHash.substring(0, 10)}... (โควตา ${DAILY_AI_LIMIT} ครั้ง/วัน, ใช้งานแล้ว ${todayUsageByIp} ครั้ง)`,
        user.email,
      );

      return res.status(429).json({
        success: false,
        error: `ขออภัย อุปกรณ์หรือเครือข่ายของคุณได้ใช้งานโควตา AI Chef ครบกำหนด ${DAILY_AI_LIMIT} ครั้งต่อวันแล้ว เพื่อป้องกันการส่งคำขอมากเกินไป กรุณาลองใหม่อีกครั้งในวันพรุ่งนี้`,
      });
    }

    // 2. Check limit by User ID
    const todayUsage = await db.getAiUsageCount(userId);
    if (todayUsage >= DAILY_AI_LIMIT) {
      // Log suspicious request attempt to audit logs
      await db.addAuditLog(
        "system@fridgemate.com",
        "SUSPICIOUS_AI_USAGE",
        `ผู้ใช้งาน ${user.name} (${user.email}) พยายามกดปรุงเมนูด่วนด้วย AI เกินโควตาจำกัดประจำวัน (โควตา ${DAILY_AI_LIMIT} ครั้ง/วัน, ใช้งานสำเร็จแล้ว ${todayUsage} ครั้ง)`,
        user.email,
      );

      return res.status(429).json({
        success: false,
        error: `คุณใช้งานโควตา AI Chef ครบ ${DAILY_AI_LIMIT} ครั้งต่อวันแล้ว เพื่อป้องกันการส่งคำขอมากเกินไป กรุณากลับมาใช้อีกครั้งในวันพรุ่งนี้`,
      });
    }
    const prompt = `You are an expert chef specializing in Thai home cooking. The user has these ingredients that are close to expiring:
${JSON.stringify(priorityIngredients)}
Draft an easy Thai recipe that uses at least one and preferably as many of these ingredients as possible. List each priority ingredient you use in the recipe's ingredients.
Use ingredientType to identify what the user actually has. A packaged product's flavor is part of the product, so "มาม่ารสหมูสับ" means instant noodles with pork-flavored seasoning. It does not mean the user has minced pork. Do not add a flavor as a separate ingredient unless it appears separately in the input.
You can add common household seasonings (like garlic, soy sauce, sugar, salt, pepper, oil, chili), or common staples such as an egg if standard for the dish.
Make sure it is safe to eat and uses realistic cooking times.
You MUST respond ONLY with a raw JSON object matching this TypeScript structure:
{
  "title": "ชื่อสูตรอาหารด่วนภาษาไทย",
  "prep_time": "เวลาเตรียมและปรุงอาหารเสร็จ (e.g. 15 นาที)",
  "difficulty": "ง่าย" | "ปานกลาง" | "ยาก",
  "ingredients": [
    { "name": "ชื่อวัตถุดิบ", "amount": "สัดส่วนที่ระบุหน่วย เช่น 150 กรัม, 2 ช้อนโต๊ะ" }
  ],
  "instructions": [
    "ขั้นตอนที่ 1...",
    "ขั้นตอนที่ 2..."
  ]
}
Do not wrap the JSON output in markdown block formatting like \`\`\`json. Return only the raw JSON.`;

    let json;
    let text;
    try {
      json = await callGemini(prompt, apiKey, "gemini-2.5-flash");
      text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    } catch (e) {
      json = await callGemini(prompt, apiKey, "gemini-flash-latest");
      text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    }

    if (!text) throw new Error("Empty response from AI Studio");

    let cleanedText = text.trim();
    if (cleanedText.startsWith("```")) {
      cleanedText = cleanedText
        .replace(/^```(json)?/, "")
        .replace(/```$/, "")
        .trim();
    }

    const parsedRecipe = JSON.parse(cleanedText);
    const title = parsedRecipe.title || "เมนูด่วนตามใจฉัน";
    const prepTime = parsedRecipe.prep_time || "15 นาที";
    const difficulty = parsedRecipe.difficulty || "ง่าย";
    const instructions = parsedRecipe.instructions || ["ปรุงสุกตามชอบ"];
    const ingredients = deduplicateRecipeIngredients(parsedRecipe.ingredients || []);

    const isPriorityIngredient = (name: string) =>
      priorityIngredients.some((item) => isIngredientMatch(name, item.name));
    const usesPriorityIngredient = ingredients.some(({ name }) => isPriorityIngredient(name));
    const usesFlavorAsIngredient = ingredients.some(({ name }) =>
      !isPriorityIngredient(name) && priorityIngredients.some(({ flavor }) =>
        flavor && isIngredientMatch(name, flavor),
      ),
    );
    if (!usesPriorityIngredient || usesFlavorAsIngredient) {
      return res.status(502).json({
        success: false,
        error: "AI ยังสร้างสูตรที่ตรงกับวัตถุดิบใกล้หมดอายุไม่ได้ กรุณาลองอีกครั้ง",
      });
    }

    // Save recipe as a user custom recipe so it is persistent!
    const newRecipe = await db.addCustomRecipe(
      userId,
      title,
      prepTime,
      difficulty,
      instructions,
      ingredients,
      false, // is_global = false (personal recipe)
    );

    // Log AI quota consumption ONLY after successful generation and saving (with IP hash)
    await db.logAiUsage(userId, ipHash);

    res.status(201).json({ success: true, data: newRecipe });
  } catch (error: any) {
    console.error("[AI Recipe Generator Error]", error.message);
    res.status(500).json({
      success: false,
      error: "เกิดข้อผิดพลาดในการสร้างสูตรอาหารด้วย AI: " + error.message,
    });
  }
});

export default router;
