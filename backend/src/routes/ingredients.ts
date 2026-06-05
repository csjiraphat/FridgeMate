import { Router, Request, Response } from 'express';
import { getDatabase } from '../db';

const router = Router();
const db = getDatabase();

// Pre-defined QR Code mappings for simulated packaging scans
const QR_MOCK_DATA: Record<string, { name: string; category: string; quantity: number; unit: string; expiryDays: number }> = {
  'qr-milk-123': {
    name: 'นมสดพาสเจอร์ไรส์ เมจิ',
    category: 'Dairy',
    quantity: 1,
    unit: 'ขวด',
    expiryDays: 7
  },
  'qr-salmon-456': {
    name: 'เนื้อแซลมอนสดแช่เย็น',
    category: 'Seafood',
    quantity: 1,
    unit: 'ชิ้น',
    expiryDays: 4
  },
  'qr-cheese-789': {
    name: 'เชดดาร์ชีสแผ่น',
    category: 'Dairy',
    quantity: 1,
    unit: 'แพ็ค',
    expiryDays: 14
  },
  'qr-chicken-012': {
    name: 'อกไก่สดอนามัย S-Pure',
    category: 'Meat',
    quantity: 500,
    unit: 'กรัม',
    expiryDays: 5
  },
  'qr-broccoli-345': {
    name: 'บล็อคโคลี่ออร์แกนิก',
    category: 'Vegetables',
    quantity: 1,
    unit: 'หัว',
    expiryDays: 6
  }
};

// GET /api/ingredients - Fetch all ingredients for user
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = (req.query.userId as string) || 'e5b152bc-44eb-4100-8f92-b43b3558832a';
    const ingredients = await db.getIngredients(userId);
    res.json({ success: true, data: ingredients });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/ingredients/scan - Lookup QR packaging details
router.get('/scan', (req: Request, res: Response) => {
  const code = req.query.code as string;
  if (!code) {
    return res.status(400).json({ success: false, error: 'QR code parameter is required' });
  }

  const mockItem = QR_MOCK_DATA[code];
  if (!mockItem) {
    return res.status(404).json({ 
      success: false, 
      error: 'ไม่พบข้อมูลบรรจุภัณฑ์ในระบบ (Unknown package QR Code)' 
    });
  }

  // Calculate default expiry date
  const expiryDate = new Date();
  expiryDate.setDate(expiryDate.getDate() + mockItem.expiryDays);

  res.json({
    success: true,
    data: {
      ...mockItem,
      expiryDate: expiryDate.toISOString().split('T')[0]
    }
  });
});

// POST /api/ingredients - Add new ingredient (Quick Add / Form)
router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = req.body.userId || 'e5b152bc-44eb-4100-8f92-b43b3558832a';
    const { name, category, quantity, unit, expiryDate } = req.body;

    if (!name || !category || !expiryDate) {
      return res.status(400).json({ success: false, error: 'Name, category, and expiryDate are required' });
    }

    const newIng = await db.addIngredient(
      userId,
      name,
      category,
      parseFloat(quantity) || 1,
      unit || 'pcs',
      expiryDate
    );

    res.status(201).json({ success: true, data: newIng });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// PUT /api/ingredients/:id - Update ingredient (Inline Edit)
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, category, quantity, unit, expiryDate } = req.body;

    if (!name || !category || !expiryDate) {
      return res.status(400).json({ success: false, error: 'Name, category, and expiryDate are required' });
    }

    const updatedIng = await db.updateIngredient(
      id,
      name,
      category,
      parseFloat(quantity) || 1,
      unit || 'pcs',
      expiryDate
    );

    res.json({ success: true, data: updatedIng });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE /api/ingredients/:id - Remove or consume ingredient
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const success = await db.deleteIngredient(id);
    if (!success) {
      return res.status(404).json({ success: false, error: 'Ingredient not found' });
    }
    res.json({ success: true, message: 'Ingredient removed' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
