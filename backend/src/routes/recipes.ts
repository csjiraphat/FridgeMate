import { Router, Request, Response } from 'express';
import { getDatabase, Recipe } from '../db';

const router = Router();
const db = getDatabase();

// Helper function to normalize strings for robust ingredient matching
function normalizeString(str: string): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '') // remove spaces
    .replace(/[เแโไไิีึืุูะาำะั็่้๊๋์]/g, (char) => {
      // Normalize common tone marks or vowels that might be missed or typoed
      // Keep vowels but remove tone marks for fuzzy matching if needed, 
      // but keeping it simple: just strip spaces and handle specific synonyms.
      return char;
    });
}

// Custom synonym mappings for common ingredients (Thai)
const SYNONYMS: Record<string, string[]> = {
  'ผักบุ้ง': ['ผักบุ้ง', 'ผักบุง', 'ผักบุ้งจีน', 'ผักบุ้งไทย'],
  'หมูสับ': ['หมูสับ', 'เนื้อหมูบด', 'หมูบด', 'หมูเนื้อแดงสับ', 'เนื้อหมู'],
  'ไข่ไก่': ['ไข่ไก่', 'ไข่', 'ไข่สด'],
  'เต้าหู้หลอด': ['เต้าหู้หลอด', 'เต้าหู้', 'เต้าหู้ขาว'],
  'ผักกาดขาว': ['ผักกาดขาว', 'ผักกาด'],
  'กระเทียม': ['กระเทียม', 'กระเทียมจีน', 'กระเทียมไทย'],
  'พริกขี้หนู': ['พริกขี้หนู', 'พริก', 'พริกสด'],
  'แซลมอน': ['แซลมอน', 'ปลาแซลมอน', 'แซลมอนสด', 'แซลมอนนอร์เวย์'],
  'หอมใหญ่': ['หอมใหญ่', 'หัวหอมใหญ่', 'หอมหัวใหญ่'],
  'ต้นหอม': ['ต้นหอม', 'ต้นหอมซอย']
};

// Check if a recipe ingredient matches a fridge ingredient
function isIngredientMatch(recipeIngName: string, fridgeIngName: string): boolean {
  const normRecipe = normalizeString(recipeIngName);
  const normFridge = normalizeString(fridgeIngName);

  // 1. Direct contains check
  if (normRecipe.includes(normFridge) || normFridge.includes(normRecipe)) {
    return true;
  }

  // 2. Check synonyms
  for (const [key, list] of Object.entries(SYNONYMS)) {
    // If the recipe ingredient is related to this key
    const isRecipeMatch = key.includes(normRecipe) || normRecipe.includes(key) || list.some(s => normalizeString(s).includes(normRecipe));
    // If the fridge ingredient is related to this key
    const isFridgeMatch = key.includes(normFridge) || normFridge.includes(key) || list.some(s => normalizeString(s).includes(normFridge));

    if (isRecipeMatch && isFridgeMatch) {
      return true;
    }
  }

  // 3. Simple character overlap ratio (Levenshtein/overlap) for minor typos
  const intersection = [...normRecipe].filter(char => normFridge.includes(char));
  const overlapRatio = intersection.length / Math.max(normRecipe.length, normFridge.length);
  if (overlapRatio > 0.7) {
    return true; // Over 70% characters match
  }

  return false;
}

// GET /api/recipes - Get all recipes with match percentages based on fridge
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = (req.query.userId as string) || 'e5b152bc-44eb-4100-8f92-b43b3558832a';
    
    // Get all recipes & current user ingredients
    const [recipes, fridgeItems] = await Promise.all([
      db.getRecipes(userId),
      db.getIngredients(userId)
    ]);

    // Calculate match percentages
    const matchedRecipes = recipes.map((recipe) => {
      const recipeIngredients = recipe.ingredients || [];
      if (recipeIngredients.length === 0) {
        return { ...recipe, matchPercentage: 0, matchedIngredients: [], missingIngredients: [] };
      }

      const matched: string[] = [];
      const missing: string[] = [];

      recipeIngredients.forEach((recipeIng) => {
        // Find if this ingredient is matched in the fridge
        const isFound = fridgeItems.some((fridgeIng) => 
          isIngredientMatch(recipeIng.name, fridgeIng.name)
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
        missingIngredients: missing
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
router.post('/favorite', async (req: Request, res: Response) => {
  try {
    const userId = req.body.userId || 'e5b152bc-44eb-4100-8f92-b43b3558832a';
    const { recipeId } = req.body;

    if (!recipeId) {
      return res.status(400).json({ success: false, error: 'Recipe ID is required' });
    }

    const isFavorite = await db.toggleFavoriteRecipe(userId, recipeId);
    res.json({ success: true, isFavorite });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Helper to check if a user is admin
async function isAdminUser(userId: string): Promise<boolean> {
  if (!userId) return false;
  const user = await db.findUserById(userId);
  return user?.role === 'admin';
}

// POST /api/recipes - Add a custom recipe
router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = req.body.userId || 'e5b152bc-44eb-4100-8f92-b43b3558832a';
    const { title, prepTime, difficulty, instructions, ingredients } = req.body;

    if (!title || !instructions || !ingredients || !Array.isArray(instructions) || !Array.isArray(ingredients)) {
      return res.status(400).json({ 
        success: false, 
        error: 'Title, instructions (array), and ingredients (array of {name, amount}) are required' 
      });
    }

    // เช็คสิทธิ์เพื่อบันทึกเป็นสูตรอาหารสากล
    const isGlobal = await isAdminUser(userId);

    const newRecipe = await db.addCustomRecipe(
      userId,
      title,
      prepTime || '15 mins',
      difficulty || 'ง่าย',
      instructions,
      ingredients,
      isGlobal
    );

    if (newRecipe && isGlobal) {
      const adminUser = await db.findUserById(userId);
      if (adminUser) {
        await db.addAuditLog(
          adminUser.email,
          'CREATE_RECIPE',
          `สร้างสูตรอาหารส่วนกลาง: ${title}`
        );
      }
    }

    res.status(201).json({ success: true, data: newRecipe });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// PUT /api/recipes/admin/:id/toggle - Toggle recipe active status (Admin only)
router.put('/admin/:id/toggle', async (req: Request, res: Response) => {
  try {
    const adminId = req.body.adminId as string;
    const { isActive } = req.body;
    const recipeId = req.params.id;

    if (!await isAdminUser(adminId)) {
      return res.status(403).json({ success: false, error: 'ไม่มีสิทธิ์เข้าถึงข้อมูลผู้ดูแลระบบ' });
    }

    const adminUser = await db.findUserById(adminId);
    const allRecipes = await db.getRecipes(adminId);
    const targetRecipe = allRecipes.find(r => r.id === recipeId);
    const recipeTitle = targetRecipe ? targetRecipe.title : 'ไม่ระบุชื่อ';

    const success = await db.setRecipeActiveStatus(recipeId, isActive);

    if (success && adminUser) {
      await db.addAuditLog(
        adminUser.email,
        isActive ? 'ACTIVATE_RECIPE' : 'DEACTIVATE_RECIPE',
        `${isActive ? 'เปิด' : 'ปิด'}การใช้งานสูตรอาหาร: ${recipeTitle}`
      );
    }

    res.json({ success, message: isActive ? 'เปิดใช้งานสูตรอาหารเรียบร้อยแล้ว' : 'ปิดใช้งานสูตรอาหารเรียบร้อยแล้ว' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE /api/recipes/admin/:id - Delete recipe (Admin only)
router.delete('/admin/:id', async (req: Request, res: Response) => {
  try {
    const adminId = req.query.adminId as string;
    const recipeId = req.params.id;

    if (!await isAdminUser(adminId)) {
      return res.status(403).json({ success: false, error: 'ไม่มีสิทธิ์เข้าถึงข้อมูลผู้ดูแลระบบ' });
    }

    const adminUser = await db.findUserById(adminId);
    const allRecipes = await db.getRecipes(adminId);
    const targetRecipe = allRecipes.find(r => r.id === recipeId);
    const recipeTitle = targetRecipe ? targetRecipe.title : 'ไม่ระบุชื่อ';

    const success = await db.deleteRecipe(recipeId);

    if (success && adminUser) {
      await db.addAuditLog(
        adminUser.email,
        'DELETE_RECIPE',
        `ลบสูตรอาหารส่วนกลางอย่างถาวร: ${recipeTitle}`
      );
    }

    res.json({ success, message: 'ลบสูตรอาหารออกจากระบบสำเร็จ' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});


export default router;
