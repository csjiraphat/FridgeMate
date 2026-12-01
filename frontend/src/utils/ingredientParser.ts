export interface ParsedIngredient {
  category: string;
  unit: string;
  expiryDays: number;
}

// Map categories to default shelf life (in days)
const DEFAULT_EXPIRY_BY_CATEGORY: Record<string, number> = {
  Dairy: 7,
  Meat: 4,
  Seafood: 3,
  Fruits: 10,
  Vegetables: 5,
  Frozen: 90,
  Pantry: 180,
};

// Map categories to default units
const DEFAULT_UNIT_BY_CATEGORY: Record<string, string> = {
  Dairy: "ขวด",
  Meat: "กรัม",
  Seafood: "ตัว",
  Fruits: "ลูก",
  Vegetables: "กำ",
  Frozen: "แพ็ค",
  Pantry: "ขวด",
};

// High-Priority specific exact matches or starting keywords
const EXACT_MATCHES: Record<string, ParsedIngredient> = {
  // Northern Dialect (ภาษาเหนือ)
  จิ้น: { category: "Meat", unit: "กรัม", expiryDays: 4 },
  จิ้นหมู: { category: "Meat", unit: "กรัม", expiryDays: 4 },
  จิ้นวัว: { category: "Meat", unit: "กรัม", expiryDays: 4 },
  จิ้นควาย: { category: "Meat", unit: "กรัม", expiryDays: 4 },
  จิ้นส้ม: { category: "Meat", unit: "ห่อ", expiryDays: 7 }, // แหนมเหนือ
  ผักแคบ: { category: "Vegetables", unit: "กำ", expiryDays: 5 }, // ตำลึง
  ผักหละ: { category: "Vegetables", unit: "กำ", expiryDays: 4 }, // ชะอม
  ชะอม: { category: "Vegetables", unit: "กำ", expiryDays: 4 },
  มะเขือส้ม: { category: "Vegetables", unit: "ลูก", expiryDays: 7 }, // มะเขือเทศ
  บะเต้า: { category: "Fruits", unit: "ลูก", expiryDays: 10 }, // แตงโมค้างคืน/สด
  น้ำพริกหนุ่ม: { category: "Pantry", unit: "กระปุก", expiryDays: 7 },
  แคบหมู: { category: "Pantry", unit: "ถุง", expiryDays: 30 },
  น้ำพริกอ่อง: { category: "Pantry", unit: "กระปุก", expiryDays: 7 },

  // Northeastern Dialect (ภาษาอีสาน)
  บักหุ่ง: { category: "Vegetables", unit: "ลูก", expiryDays: 10 }, // มะละกอ
  บักเขือ: { category: "Vegetables", unit: "ลูก", expiryDays: 7 }, // มะเขือ
  บักพริก: { category: "Vegetables", unit: "เม็ด", expiryDays: 10 }, // พริก
  ผักขะแยง: { category: "Vegetables", unit: "กำ", expiryDays: 4 }, // ผักแขยง
  ปลาแดก: { category: "Pantry", unit: "ขวด", expiryDays: 180 }, // ปลาร้า
  แดก: { category: "Pantry", unit: "ขวด", expiryDays: 180 },
  ปลาร้า: { category: "Pantry", unit: "ขวด", expiryDays: 180 },

  // Southern Dialect (ภาษาใต้)
  ดีปลี: { category: "Vegetables", unit: "เม็ด", expiryDays: 10 }, // พริก
  ลูกตอ: { category: "Vegetables", unit: "ฝัก", expiryDays: 10 }, // สะตอ
  สะตอ: { category: "Vegetables", unit: "ฝัก", expiryDays: 10 },
  น้ำบูดู: { category: "Pantry", unit: "ขวด", expiryDays: 180 }, // น้ำบูดู
  แกงไตปลา: { category: "Pantry", unit: "ถุง", expiryDays: 7 },
  คั่วกลิ้ง: { category: "Meat", unit: "กรัม", expiryDays: 4 },

  // Common Slang & Local Processed foods
  หมูเด้ง: { category: "Meat", unit: "กรัม", expiryDays: 4 },
  บะช่อ: { category: "Meat", unit: "กรัม", expiryDays: 4 },
  หมูยอ: { category: "Meat", unit: "แท่ง", expiryDays: 14 },
  แหนม: { category: "Meat", unit: "ห่อ", expiryDays: 10 },
  กุนเชียง: { category: "Pantry", unit: "ถุง", expiryDays: 60 },
  หมูหยอง: { category: "Pantry", unit: "ถุง", expiryDays: 90 },
  หมูแผ่น: { category: "Pantry", unit: "ถุง", expiryDays: 90 },
  เบคอน: { category: "Meat", unit: "แพ็ค", expiryDays: 14 },
  แฮม: { category: "Meat", unit: "แพ็ค", expiryDays: 14 },
  โบโลน่า: { category: "Meat", unit: "แพ็ค", expiryDays: 7 },
  สเต็ก: { category: "Meat", unit: "ชิ้น", expiryDays: 5 },
  ริบอาย: { category: "Meat", unit: "ชิ้น", expiryDays: 5 },
  ทีโบน: { category: "Meat", unit: "ชิ้น", expiryDays: 5 },
  ปูอัด: { category: "Seafood", unit: "แพ็ค", expiryDays: 14 },
  ลูกชิ้น: { category: "Meat", unit: "ถุง", expiryDays: 7 },
  ลูกชิ้นปลา: { category: "Seafood", unit: "ถุง", expiryDays: 7 },
  เต้าหู้ไข่: { category: "Dairy", unit: "หลอด", expiryDays: 10 },
  เต้าหู้หลอด: { category: "Dairy", unit: "หลอด", expiryDays: 10 },
  เต้าหู้กระดาน: { category: "Dairy", unit: "ก้อน", expiryDays: 5 },
  มาม่า: { category: "Pantry", unit: "ซอง", expiryDays: 180 },
  กะปิ: { category: "Pantry", unit: "กระปุก", expiryDays: 180 },
  เกลือ: { category: "Pantry", unit: "ถุง", expiryDays: 365 },
  น้ำปลา: { category: "Pantry", unit: "ขวด", expiryDays: 180 },
  ผงชูรส: { category: "Pantry", unit: "ซอง", expiryDays: 365 },
  รสดี: { category: "Pantry", unit: "ซอง", expiryDays: 180 },
  คนอร์: { category: "Pantry", unit: "กล่อง", expiryDays: 180 },
  เนยเค็ม: { category: "Dairy", unit: "ก้อน", expiryDays: 30 },
  เนยจืด: { category: "Dairy", unit: "ก้อน", expiryDays: 30 },
  ชีส: { category: "Dairy", unit: "แพ็ค", expiryDays: 21 },
  ไข่เค็ม: { category: "Meat", unit: "ฟอง", expiryDays: 30 },
  ไข่เยี่ยวม้า: { category: "Meat", unit: "ฟอง", expiryDays: 30 },
  ไข่ไก่: { category: "Meat", unit: "ฟอง", expiryDays: 14 },
  ไข่เป็ด: { category: "Meat", unit: "ฟอง", expiryDays: 14 },
  นมจืด: { category: "Dairy", unit: "ขวด", expiryDays: 7 },
  นมสด: { category: "Dairy", unit: "ขวด", expiryDays: 7 },
};

// Keyword based rules
const RULES = [
  {
    category: "Frozen",
    keywords: [
      "แช่แข็ง",
      "แช่ฟิต",
      "ฟรอเซน",
      "frozen",
      "ไอศกรีม",
      "ไอติม",
      "เฟรนช์ฟรายส์",
      "นักเก็ต",
    ],
    expiryDays: 90,
    unit: "แพ็ค",
  },
  {
    category: "Pantry",
    keywords: [
      "แห้ง",
      "อบแห้ง",
      "แดดเดียว",
      "กระป๋อง",
      "ดอง",
      "เจียว",
      "ป่น",
      "ตากแห้ง",
      "น้ำเชื่อม",
      "เชื่อม",
    ],
    expiryDays: 90,
    unit: "ถุง",
  },
  {
    category: "Vegetables",
    keywords: [
      "ผัก",
      "กวางตุ้ง",
      "คะน้า",
      "กะหล่ำ",
      "มะเขือ",
      "พริก",
      "กระเทียม",
      "หอม",
      "ขิง",
      "ข่า",
      "ตะไคร้",
      "บล็อคโคลี่",
      "แครอท",
      "หน่อไม้",
      "เห็ด",
      "ตำลึง",
      "ชะอม",
      "กระเพรา",
      "กะเพรา",
      "โหระพา",
      "แตงกวา",
      "มะนาว",
      "ฟักทอง",
      "คื่นฉ่าย",
      "ผักชี",
      "ต้นหอม",
      "ใบมะกรูด",
      "กะปิเจ",
      "หน่อไม้ฝรั่ง",
      "ถั่วฝักยาว",
    ],
    expiryDays: 5,
    unit: "กำ",
  },
  {
    category: "Meat",
    keywords: [
      "หมู",
      "ไก่",
      "ไข่",
      "เนื้อ",
      "เป็ด",
      "ห่าน",
      "แกะ",
      "แพะ",
      "เอ็น",
      "ตับ",
      "ไส้กรอก",
      "แฮม",
      "เบคอน",
      "โบโลน่า",
      "ลูกชิ้น",
      "บะช่อ",
      "หมูเด้ง",
      "หมูยอ",
      "ซี่โครง",
      "สันนอก",
      "สันใน",
      "สามชั้น",
      "อกไก่",
      "น่อง",
      "ปีก",
    ],
    expiryDays: 4,
    unit: "กรัม",
  },
  {
    category: "Seafood",
    keywords: [
      "ปลา",
      "กุ้ง",
      "หอย",
      "ปู",
      "แซลมอน",
      "หมึก",
      "ปลาหมึก",
      "กั้ง",
      "แมงกะพรุน",
      "ปูอัด",
      "ดอลลี่",
      "ทูน่า",
      "ซาบะ",
      "ล็อบสเตอร์",
      "ปูดำ",
      "หอยนางรม",
    ],
    expiryDays: 3,
    unit: "ตัว",
  },
  {
    category: "Dairy",
    keywords: [
      "นม",
      "เนย",
      "ชีส",
      "โยเกิร์ต",
      "เต้าหู้",
      "ครีม",
      "วิปครีม",
      "มาร์การีน",
    ],
    expiryDays: 10,
    unit: "ชิ้น",
  },
  {
    category: "Fruits",
    keywords: [
      "ส้ม",
      "แอปเปิ้ล",
      "กล้วย",
      "มะม่วง",
      "แตงโม",
      "ทุเรียน",
      "มังคุด",
      "สับปะรด",
      "องุ่น",
      "สตรอเบอร์",
      "บลูเบอร์",
      "อะโวคาโด",
      "มะพร้าว",
      "ลำไย",
      "ลิ้นจี่",
      "ฝรั่ง",
      "แก้วมังกร",
      "เชอร์รี่",
      "สาลี่",
      "พี้ช",
    ],
    expiryDays: 10,
    unit: "ลูก",
  },
  {
    category: "Pantry",
    keywords: [
      "ข้าว",
      "บะหมี่",
      "มาม่า",
      "วุ้นเส้น",
      "พริกไทย",
      "น้ำปลา",
      "ซีอิ๊ว",
      "ซอส",
      "เกลือ",
      "น้ำตาล",
      "กะปิ",
      "น้ำมัน",
      "คนอร์",
      "รสดี",
      "ผงชูรส",
      "แป้ง",
      "เส้น",
      "ถั่ว",
      "เต้าเจี้ยว",
      "น้ำจิ้ม",
      "ชา",
      "กาแฟ",
      "ผง",
    ],
    expiryDays: 180,
    unit: "ขวด",
  },
];

export function findExactIngredient(name: string): ParsedIngredient | undefined {
  const key = name.trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(EXACT_MATCHES, key)) {
    return { ...EXACT_MATCHES[key] };
  }
}

export const parseThaiIngredient = (name: string): ParsedIngredient => {
  const normalized = name.trim().toLowerCase();

  if (!normalized) {
    return {
      category: "Pantry",
      unit: "ชิ้น",
      expiryDays: 5,
    };
  }

  // 1. Check full names before trying variants.
  const exactMatch = findExactIngredient(normalized);
  if (exactMatch) return exactMatch;

  for (const [key, value] of Object.entries(EXACT_MATCHES)) {
    if (
      normalized.startsWith(key + " ") ||
      normalized.startsWith(key + "สด") ||
      normalized.endsWith(" " + key)
    ) {
      return { ...value };
    }
  }

  // 2. Suffix / Prefix Modifier checks first (e.g. "หมูสามชั้นแช่แข็ง" -> should be Frozen, "กุ้งแห้ง" -> should be Pantry)
  const isFrozen = RULE_CHECK(normalized, RULES[0].keywords); // Frozen keywords
  const isPantryDry = RULE_CHECK(normalized, RULES[1].keywords); // Dry keywords

  if (isFrozen) {
    // Find base category first (e.g. Meat if it contains "หมู")
    const baseCategory = getBaseCategory(normalized);
    return {
      category: "Frozen",
      unit: "แพ็ค",
      expiryDays: 90,
    };
  }

  if (isPantryDry) {
    return {
      category: "Pantry",
      unit: "ถุง",
      expiryDays: 90,
    };
  }

  // 3. Regular Rules Matching
  for (const rule of RULES.slice(2)) {
    // Skip frozen and pantry dry rules
    if (RULE_CHECK(normalized, rule.keywords)) {
      return {
        category: rule.category,
        unit: rule.unit,
        expiryDays: rule.expiryDays,
      };
    }
  }

  // 4. Default fallback category based on common patterns
  return {
    category: "Pantry",
    unit: "ชิ้น",
    expiryDays: 7,
  };
};

// Helper: Check if name contains any of the keywords
const RULE_CHECK = (normalized: string, keywords: string[]): boolean => {
  return keywords.some((kw) => normalized.includes(kw));
};

// Helper: Get base category before modifier was applied
const getBaseCategory = (normalized: string): string => {
  for (const rule of RULES.slice(2)) {
    if (RULE_CHECK(normalized, rule.keywords)) {
      return rule.category;
    }
  }
  return "Meat"; // Fallback base category
};
