/**
 * Barcode & Product Lookup Service using Open Food Facts API
 * For FridgeMate (Production Stage)
 */

export interface OFFProductResult {
  name: string;
  category: string;
  quantity: number;
  unit: string;
  expiryDate: string;
}

// Map of keywords to FridgeMate categories and their default shelf life (in days)
const CATEGORY_RULES = [
  {
    category: "Dairy",
    keywords: [
      "milk",
      "yogurt",
      "cheese",
      "butter",
      "cream",
      "dairy",
      "นม",
      "เนย",
      "ชีส",
      "โยเกิร์ต",
    ],
    expiryDays: 7,
  },
  {
    category: "Seafood",
    keywords: [
      "fish",
      "salmon",
      "seafood",
      "shrimp",
      "prawn",
      "tuna",
      "crab",
      "squid",
      "seaweed",
      "ปลา",
      "ทะเล",
      "กุ้ง",
      "ปู",
      "หอย",
      "ปลาหมึก",
    ],
    expiryDays: 3,
  },
  {
    category: "Meat",
    keywords: [
      "meat",
      "chicken",
      "egg",
      "pork",
      "beef",
      "poultry",
      "sausage",
      "ham",
      "bacon",
      "เนื้อ",
      "ไก่",
      "ไข่",
      "หมู",
      "วัว",
      "ไส้กรอก",
      "เบคอน",
    ],
    expiryDays: 3,
  },
  {
    category: "Fruits",
    keywords: [
      "fruit",
      "berry",
      "apple",
      "banana",
      "orange",
      "grape",
      "mango",
      "ผลไม้",
      "แอปเปิ้ล",
      "กล้วย",
      "ส้ม",
      "องุ่น",
      "มะม่วง",
    ],
    expiryDays: 5,
  },
  {
    category: "Vegetables",
    keywords: [
      "vegetable",
      "salad",
      "broccoli",
      "potato",
      "onion",
      "tomato",
      "garlic",
      "herb",
      "ผัก",
      "สลัด",
      "บล็อคโคลี่",
      "มันฝรั่ง",
      "หอมหัวใหญ่",
      "มะเขือเทศ",
      "กระเทียม",
    ],
    expiryDays: 5,
  },
  {
    category: "Frozen",
    keywords: ["frozen", "ice cream", "แช่แข็ง", "ไอศกรีม", "ไอติม"],
    expiryDays: 90,
  },
  {
    category: "Snacks",
    keywords: [
      "snack",
      "chip",
      "cookie",
      "biscuit",
      "candy",
      "chocolate",
      "jelly",
      "bakery",
      "bread",
      "dessert",
      "ขนม",
      "คุกกี้",
      "บิสกิต",
      "ลูกอม",
      "ช็อกโกแลต",
      "เจลลี่",
      "เบเกอรี่",
      "ขนมปัง",
      "ของหวาน",
      "มันฝรั่งแผ่น",
    ],
    expiryDays: 30,
  },
  {
    category: "Beverages",
    keywords: [
      "beverage",
      "drink",
      "soda",
      "juice",
      "water",
      "tea",
      "coffee",
      "milk tea",
      "beer",
      "wine",
      "coke",
      "pepsi",
      "เครื่องดื่ม",
      "น้ำอัดลม",
      "น้ำผลไม้",
      "น้ำดื่ม",
      "ชา",
      "กาแฟ",
      "เบียร์",
      "ไวน์",
      "น้ำโซดา",
      "ชานม",
      "น้ำส้ม",
      "น้ำเก๊กฮวย",
    ],
    expiryDays: 60,
  },
  {
    category: "Pantry",
    keywords: [
      "canned",
      "condiment",
      "sauce",
      "rice",
      "pasta",
      "sugar",
      "salt",
      "oil",
      "flour",
      "เครื่องปรุง",
      "ซอส",
      "ข้าว",
      "เส้น",
      "น้ำตาล",
      "เกลือ",
      "น้ำมัน",
      "กะปิ",
      "ปลาร้า",
      "ซีอิ๊ว",
      "น้ำปลา",
      "พริกแกง",
    ],
    expiryDays: 180,
  },
];

/**
 * Parses the product quantity string (e.g. "500 g", "1 L", "4 pieces") into numeric quantity and unit string.
 */
function parseQuantityAndUnit(quantityStr: string | undefined): {
  quantity: number;
  unit: string;
} {
  if (!quantityStr) {
    return { quantity: 1, unit: "ชิ้น" };
  }

  const cleanStr = quantityStr.trim();
  // Regex to match numbers (including decimals) and unit suffix
  const match = cleanStr.match(/^([\d.,]+)\s*(.*)$/);
  if (match) {
    const numericPart = parseFloat(match[1].replace(/,/g, ""));
    const unitPart = match[2].trim() || "ชิ้น";
    return {
      quantity: isNaN(numericPart) ? 1 : numericPart,
      unit: unitPart,
    };
  }

  return { quantity: 1, unit: cleanStr || "ชิ้น" };
}

/**
 * Searches keywords inside product categories and name to determine the best FridgeMate category
 */
function determineCategoryAndExpiry(
  name: string,
  categoriesStr: string,
  categoriesTags: string[],
): { category: string; expiryDays: number } {
  const contentToSearch =
    `${name} ${categoriesStr} ${categoriesTags.join(" ")}`.toLowerCase();

  for (const rule of CATEGORY_RULES) {
    for (const keyword of rule.keywords) {
      if (contentToSearch.includes(keyword.toLowerCase())) {
        return {
          category: rule.category,
          expiryDays: rule.expiryDays,
        };
      }
    }
  }

  // Default fallback is Pantry (dry items) with 7 days if unknown
  return { category: "Pantry", expiryDays: 7 };
}

/**
 * Fetches food product details from Open Food Facts API
 * @param barcode Barcode string (EAN-13, UPC, etc.)
 */
export async function fetchProductFromOpenFoodFacts(
  barcode: string,
): Promise<OFFProductResult> {
  const normalizedBarcode = barcode.trim();
  if (!/^\d+$/.test(normalizedBarcode)) {
    throw new Error("Invalid barcode: expected numeric digits");
  }

  const url = `https://world.openfoodfacts.org/api/v3.6/product/${encodeURIComponent(normalizedBarcode)}.json?fields=product_name,product_name_th,product_name_en,brands,quantity,product_quantity,product_quantity_unit,categories,categories_tags`;

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "FridgeMate - React Native Expo Application - Version 1.0",
      },
    });

    // A missing barcode is a normal lookup miss; the scanner can try its fallbacks.
    if (response.status === 404) {
      throw new Error(
        `ไม่พบข้อมูลบาร์โค้ด ${normalizedBarcode} ใน Open Food Facts`,
      );
    }

    if (!response.ok) {
      throw new Error(`Open Food Facts API returned status ${response.status}`);
    }

    const json = await response.json();

    // API v3 returns a string status; v2 used numeric status 1.
    const found = json.status === 1 || ["success", "success_with_warnings", "success_with_errors"].includes(json.status);
    if (!found || !json.product) {
      throw new Error("ไม่พบข้อมูลสินค้านี้ในฐานข้อมูลสากล Open Food Facts");
    }

    const prod = json.product;

    // Resolve name with priorities: Thai -> English -> generic name
    let productName = [prod.product_name_th, prod.product_name, prod.product_name_en]
      .find((value): value is string => typeof value === "string" && !!value.trim())?.trim();
    if (!productName) {
      throw new Error("ข้อมูลสินค้านี้ยังไม่มีชื่อในฐานข้อมูล Open Food Facts");
    }

    // Append brand if available to make it look premium
    const brand = prod.brands ? prod.brands.split(",")[0].trim() : "";
    if (brand && !productName.toLowerCase().includes(brand.toLowerCase())) {
      productName = `${productName} (${brand})`;
    }

    const categoriesStr = prod.categories || "";
    const categoriesTags = prod.categories_tags || [];

    const { category, expiryDays } = determineCategoryAndExpiry(
      productName,
      categoriesStr,
      categoriesTags,
    );
    const { quantity, unit } = parseQuantityAndUnit(prod.quantity);

    // Calculate estimated expiry date
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + expiryDays);

    return {
      name: productName,
      category,
      quantity,
      unit,
      expiryDate: expiryDate.toISOString().split("T")[0],
    };
  } catch (error: any) {
    console.warn("[OFF API] Fetch failed:", error.message);
    throw error;
  }
}
