export interface ParsedIngredient {
  category: string;
  unit: string;
  expiryDays: number;
}

const EXACT_MATCHES: Record<string, ParsedIngredient> = {
  จิ้น: { category: "Meat", unit: "กรัม", expiryDays: 4 },
  จิ้นหมู: { category: "Meat", unit: "กรัม", expiryDays: 4 },
  จิ้นวัว: { category: "Meat", unit: "กรัม", expiryDays: 4 },
  จิ้นควาย: { category: "Meat", unit: "กรัม", expiryDays: 4 },
  จิ้นส้ม: { category: "Meat", unit: "ห่อ", expiryDays: 7 },
  ผักแคบ: { category: "Vegetables", unit: "กำ", expiryDays: 5 },
  ผักหละ: { category: "Vegetables", unit: "กำ", expiryDays: 4 },
  ชะอม: { category: "Vegetables", unit: "กำ", expiryDays: 4 },
  มะเขือส้ม: { category: "Vegetables", unit: "ลูก", expiryDays: 7 },
  บะเต้า: { category: "Fruits", unit: "ลูก", expiryDays: 10 },
  น้ำพริกหนุ่ม: { category: "Pantry", unit: "กระปุก", expiryDays: 7 },
  แคบหมู: { category: "Pantry", unit: "ถุง", expiryDays: 30 },
  น้ำพริกอ่อง: { category: "Pantry", unit: "กระปุก", expiryDays: 7 },
  บักหุ่ง: { category: "Vegetables", unit: "ลูก", expiryDays: 10 },
  บักเขือ: { category: "Vegetables", unit: "ลูก", expiryDays: 7 },
  บักพริก: { category: "Vegetables", unit: "เม็ด", expiryDays: 10 },
  ผักขะแยง: { category: "Vegetables", unit: "กำ", expiryDays: 4 },
  ปลาแดก: { category: "Pantry", unit: "ขวด", expiryDays: 180 },
  แดก: { category: "Pantry", unit: "ขวด", expiryDays: 180 },
  ปลาร้า: { category: "Pantry", unit: "ขวด", expiryDays: 180 },
  ดีปลี: { category: "Vegetables", unit: "เม็ด", expiryDays: 10 },
  ลูกตอ: { category: "Vegetables", unit: "ฝัก", expiryDays: 10 },
  สะตอ: { category: "Vegetables", unit: "ฝัก", expiryDays: 10 },
  น้ำบูดู: { category: "Pantry", unit: "ขวด", expiryDays: 180 },
  แกงไตปลา: { category: "Pantry", unit: "ถุง", expiryDays: 7 },
  คั่วกลิ้ง: { category: "Meat", unit: "กรัม", expiryDays: 4 },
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
  ปูอัด: { category: "Seafood", unit: "แพ็ค", expiryDays: 14 },
  ลูกชิ้น: { category: "Meat", unit: "ถุง", expiryDays: 7 },
  เต้าหู้ไข่: { category: "Dairy", unit: "หลอด", expiryDays: 10 },
  เต้าหู้หลอด: { category: "Dairy", unit: "หลอด", expiryDays: 10 },
  มาม่า: { category: "Pantry", unit: "ซอง", expiryDays: 180 },
  กะปิ: { category: "Pantry", unit: "กระปุก", expiryDays: 180 },
  เนยเค็ม: { category: "Dairy", unit: "ก้อน", expiryDays: 30 },
  เนยจืด: { category: "Dairy", unit: "ก้อน", expiryDays: 30 },
  ชีส: { category: "Dairy", unit: "แพ็ค", expiryDays: 21 },
  ไข่ไก่: { category: "Meat", unit: "ฟอง", expiryDays: 14 },
  เลย์: { category: "Snacks", unit: "ซอง", expiryDays: 30 },
  ฮานามิ: { category: "Snacks", unit: "ซอง", expiryDays: 30 },
  ป๊อกกี้: { category: "Snacks", unit: "กล่อง", expiryDays: 45 },
  โอริโอ้: { category: "Snacks", unit: "ซอง", expiryDays: 45 },
  โคลอน: { category: "Snacks", unit: "กล่อง", expiryDays: 45 },
  เบนโตะ: { category: "Snacks", unit: "ซอง", expiryDays: 30 },
  ทาโร่: { category: "Snacks", unit: "ซอง", expiryDays: 30 },
  ยาคูลท์: { category: "Beverages", unit: "ขวด", expiryDays: 10 },
  ดัชมิลล์: { category: "Dairy", unit: "กล่อง", expiryDays: 12 },
  ดีดโด้: { category: "Beverages", unit: "ขวด", expiryDays: 60 },
  โค้ก: { category: "Beverages", unit: "กระป๋อง", expiryDays: 90 },
  เป๊ปซี่: { category: "Beverages", unit: "กระป๋อง", expiryDays: 90 },
  สไปรท์: { category: "Beverages", unit: "กระป๋อง", expiryDays: 90 },
  แฟนต้า: { category: "Beverages", unit: "กระป๋อง", expiryDays: 90 },
  น้ำเปล่า: { category: "Beverages", unit: "ขวด", expiryDays: 180 },
  น้ำดื่ม: { category: "Beverages", unit: "ขวด", expiryDays: 180 },
  เนสกาแฟ: { category: "Beverages", unit: "กระป๋อง", expiryDays: 60 },
  เบอร์ดี้: { category: "Beverages", unit: "กระป๋อง", expiryDays: 60 },
  กระทิงแดง: { category: "Beverages", unit: "ขวด", expiryDays: 120 },
  สปอนเซอร์: { category: "Beverages", unit: "ขวด", expiryDays: 90 },
};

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
    category: "Snacks",
    keywords: [
      "ขนม",
      "คุ้กกี้",
      "คุกกี้",
      "บิสกิต",
      "มันฝรั่ง",
      "ช็อกโกแลต",
      "ช็อคโกแลต",
      "เยลลี่",
      "เจลลี่",
      "ลูกอม",
      "หมากฝรั่ง",
      "ทาร์ต",
      "พาย",
      "เวเฟอร์",
      "ถั่วทอด",
      "แครกเกอร์",
      "snack",
      "chip",
      "cookie",
      "biscuit",
      "candy",
      "chocolate",
    ],
    expiryDays: 30,
    unit: "ซอง",
  },
  {
    category: "Beverages",
    keywords: [
      "น้ำเปล่า",
      "น้ำดื่ม",
      "น้ำแร่",
      "น้ำอัดลม",
      "โซดา",
      "โคล่า",
      "น้ำหวาน",
      "ชาเขียว",
      "ชานม",
      "กาแฟ",
      "ชา",
      "เบียร์",
      "ไวน์",
      "เหล้า",
      "แอลกอฮอล์",
      "น้ำเก๊กฮวย",
      "น้ำมะพร้าว",
      "น้ำผลไม้",
      "น้ำส้ม",
      "soda",
      "coke",
      "pepsi",
      "juice",
      "water",
      "tea",
      "coffee",
      "beer",
      "wine",
      "drink",
      "beverage",
    ],
    expiryDays: 90,
    unit: "ขวด",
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
      "ผักชี",
      "ต้นหอม",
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
      "ปูอัด",
      "ดอลลี่",
      "ทูน่า",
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
      "milk",
      "cheese",
      "yogurt",
      "butter",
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
      "แห้ง",
      "อบแห้ง",
      "แดดเดียว",
      "กระป๋อง",
      "ดอง",
      "เจียว",
      "ป่น",
      "ตากแห้ง",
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

export const parseFallback = (name: string): ParsedIngredient => {
  const normalized = name.trim().toLowerCase();

  if (!normalized) {
    return { category: "Pantry", unit: "ชิ้น", expiryDays: 5 };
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

  // 2. Iterate through RULES in order of definition
  for (const rule of RULES) {
    if (rule.keywords.some((kw) => normalized.includes(kw))) {
      return {
        category: rule.category,
        unit: rule.unit,
        expiryDays: rule.expiryDays,
      };
    }
  }

  // 3. Ultimate Fallback
  return { category: "Pantry", unit: "ชิ้น", expiryDays: 7 };
};
