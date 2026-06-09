export interface ParsedIngredient {
  category: string;
  unit: string;
  expiryDays: number;
}

const EXACT_MATCHES: Record<string, ParsedIngredient> = {
  'จิ้น': { category: 'Meat', unit: 'กรัม', expiryDays: 4 },
  'จิ้นหมู': { category: 'Meat', unit: 'กรัม', expiryDays: 4 },
  'จิ้นวัว': { category: 'Meat', unit: 'กรัม', expiryDays: 4 },
  'จิ้นควาย': { category: 'Meat', unit: 'กรัม', expiryDays: 4 },
  'จิ้นส้ม': { category: 'Meat', unit: 'ห่อ', expiryDays: 7 },
  'ผักแคบ': { category: 'Vegetables', unit: 'กำ', expiryDays: 5 },
  'ผักหละ': { category: 'Vegetables', unit: 'กำ', expiryDays: 4 },
  'มะเขือส้ม': { category: 'Vegetables', unit: 'ลูก', expiryDays: 7 },
  'บะเต้า': { category: 'Fruits', unit: 'ลูก', expiryDays: 10 },
  'น้ำพริกหนุ่ม': { category: 'Pantry', unit: 'กระปุก', expiryDays: 7 },
  'แคบหมู': { category: 'Pantry', unit: 'ถุง', expiryDays: 30 },
  'น้ำพริกอ่อง': { category: 'Pantry', unit: 'กระปุก', expiryDays: 7 },
  'บักหุ่ง': { category: 'Vegetables', unit: 'ลูก', expiryDays: 10 },
  'บักเขือ': { category: 'Vegetables', unit: 'ลูก', expiryDays: 7 },
  'บักพริก': { category: 'Vegetables', unit: 'เม็ด', expiryDays: 10 },
  'ผักขะแยง': { category: 'Vegetables', unit: 'กำ', expiryDays: 4 },
  'ปลาแดก': { category: 'Pantry', unit: 'ขวด', expiryDays: 180 },
  'แดก': { category: 'Pantry', unit: 'ขวด', expiryDays: 180 },
  'ปลาร้า': { category: 'Pantry', unit: 'ขวด', expiryDays: 180 },
  'ดีปลี': { category: 'Vegetables', unit: 'เม็ด', expiryDays: 10 },
  'ลูกตอ': { category: 'Vegetables', unit: 'ฝัก', expiryDays: 10 },
  'สะตอ': { category: 'Vegetables', unit: 'ฝัก', expiryDays: 10 },
  'น้ำบูดู': { category: 'Pantry', unit: 'ขวด', expiryDays: 180 },
  'แกงไตปลา': { category: 'Pantry', unit: 'ถุง', expiryDays: 7 },
  'คั่วกลิ้ง': { category: 'Meat', unit: 'กรัม', expiryDays: 4 },
  'หมูเด้ง': { category: 'Meat', unit: 'กรัม', expiryDays: 4 },
  'บะช่อ': { category: 'Meat', unit: 'กรัม', expiryDays: 4 },
  'หมูยอ': { category: 'Meat', unit: 'แท่ง', expiryDays: 14 },
  'แหนม': { category: 'Meat', unit: 'ห่อ', expiryDays: 10 },
  'กุนเชียง': { category: 'Pantry', unit: 'ถุง', expiryDays: 60 },
  'หมูหยอง': { category: 'Pantry', unit: 'ถุง', expiryDays: 90 },
  'หมูแผ่น': { category: 'Pantry', unit: 'ถุง', expiryDays: 90 },
  'เบคอน': { category: 'Meat', unit: 'แพ็ค', expiryDays: 14 },
  'แฮม': { category: 'Meat', unit: 'แพ็ค', expiryDays: 14 },
  'โบโลน่า': { category: 'Meat', unit: 'แพ็ค', expiryDays: 7 },
  'สเต็ก': { category: 'Meat', unit: 'ชิ้น', expiryDays: 5 },
  'ปูอัด': { category: 'Seafood', unit: 'แพ็ค', expiryDays: 14 },
  'ลูกชิ้น': { category: 'Meat', unit: 'ถุง', expiryDays: 7 },
  'เต้าหู้ไข่': { category: 'Dairy', unit: 'หลอด', expiryDays: 10 },
  'เต้าหู้หลอด': { category: 'Dairy', unit: 'หลอด', expiryDays: 10 },
  'มาม่า': { category: 'Pantry', unit: 'ซอง', expiryDays: 180 },
  'กะปิ': { category: 'Pantry', unit: 'กระปุก', expiryDays: 180 },
  'เนยเค็ม': { category: 'Dairy', unit: 'ก้อน', expiryDays: 30 },
  'เนยจืด': { category: 'Dairy', unit: 'ก้อน', expiryDays: 30 },
  'ชีส': { category: 'Dairy', unit: 'แพ็ค', expiryDays: 21 },
  'ไข่ไก่': { category: 'Dairy', unit: 'ฟอง', expiryDays: 14 },
};

const RULES = [
  {
    category: 'Frozen',
    keywords: ['แช่แข็ง', 'แช่ฟิต', 'ฟรอเซน', 'frozen', 'ไอศกรีม', 'ไอติม', 'เฟรนช์ฟรายส์', 'นักเก็ต'],
    expiryDays: 90,
    unit: 'แพ็ค',
  },
  {
    category: 'Pantry',
    keywords: ['แห้ง', 'อบแห้ง', 'แดดเดียว', 'กระป๋อง', 'ดอง', 'เจียว', 'ป่น', 'ตากแห้ง'],
    expiryDays: 90,
    unit: 'ถุง',
  },
  {
    category: 'Vegetables',
    keywords: [
      'ผัก', 'กวางตุ้ง', 'คะน้า', 'กะหล่ำ', 'มะเขือ', 'พริก', 'กระเทียม', 'หอม', 
      'ขิง', 'ข่า', 'ตะไคร้', 'บล็อคโคลี่', 'แครอท', 'หน่อไม้', 'เห็ด', 'ตำลึง', 
      'ชะอม', 'กระเพรา', 'กะเพรา', 'โหระพา', 'แตงกวา', 'มะนาว', 'ฟักทอง', 'ผักชี', 'ต้นหอม'
    ],
    expiryDays: 5,
    unit: 'กำ',
  },
  {
    category: 'Meat',
    keywords: [
      'หมู', 'ไก่', 'เนื้อ', 'เป็ด', 'แกะ', 'แพะ', 'เอ็น', 'ตับ', 'ไส้กรอก', 
      'แฮม', 'เบคอน', 'โบโลน่า', 'ลูกชิ้น', 'บะช่อ', 'หมูเด้ง', 'หมูยอ', 'ซี่โครง'
    ],
    expiryDays: 4,
    unit: 'กรัม',
  },
  {
    category: 'Seafood',
    keywords: ['ปลา', 'กุ้ง', 'หอย', 'ปู', 'แซลมอน', 'หมึก', 'ปลาหมึก', 'กั้ง', 'ปูอัด', 'ดอลลี่', 'ทูน่า'],
    expiryDays: 3,
    unit: 'ตัว',
  },
  {
    category: 'Dairy',
    keywords: ['นม', 'เนย', 'ชีส', 'ไข่', 'โยเกิร์ต', 'เต้าหู้', 'ครีม'],
    expiryDays: 10,
    unit: 'ชิ้น',
  },
  {
    category: 'Fruits',
    keywords: ['ส้ม', 'แอปเปิ้ล', 'กล้วย', 'มะม่วง', 'แตงโม', 'ทุเรียน', 'มังคุด', 'สับปะรด', 'องุ่น', 'สตรอเบอร์'],
    expiryDays: 10,
    unit: 'ลูก',
  },
  {
    category: 'Pantry',
    keywords: [
      'ข้าว', 'บะหมี่', 'มาม่า', 'วุ้นเส้น', 'พริกไทย', 'น้ำปลา', 'ซีอิ๊ว', 'ซอส', 
      'เกลือ', 'น้ำตาล', 'กะปิ', 'น้ำมัน', 'คนอร์', 'รสดี', 'ผงชูรส', 'แป้ง'
    ],
    expiryDays: 180,
    unit: 'ขวด',
  },
];

export const parseFallback = (name: string): ParsedIngredient => {
  const normalized = name.trim().toLowerCase();
  
  if (!normalized) {
    return { category: 'Pantry', unit: 'ชิ้น', expiryDays: 5 };
  }

  for (const [key, value] of Object.entries(EXACT_MATCHES)) {
    if (normalized === key || normalized.startsWith(key + ' ') || normalized.startsWith(key + 'สด') || normalized.endsWith(' ' + key)) {
      return { ...value };
    }
  }

  if (RULES[0].keywords.some(kw => normalized.includes(kw))) {
    return { category: 'Frozen', unit: 'แพ็ค', expiryDays: 90 };
  }

  if (RULES[1].keywords.some(kw => normalized.includes(kw))) {
    return { category: 'Pantry', unit: 'ถุง', expiryDays: 90 };
  }

  for (const rule of RULES.slice(2)) {
    if (rule.keywords.some(kw => normalized.includes(kw))) {
      return { category: rule.category, unit: rule.unit, expiryDays: rule.expiryDays };
    }
  }

  return { category: 'Pantry', unit: 'ชิ้น', expiryDays: 7 };
};
