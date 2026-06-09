import { Router, Request, Response } from 'express';
import { getDatabase } from '../db';
import { parseFallback } from '../utils/fallbackParser';

const router = Router();
const db = getDatabase();

// Helper function to call Gemini API with exponential backoff retry for transient errors (503, 429)
async function callGeminiWithRetry(prompt: string, apiKey: string, model: string = 'gemini-2.5-flash', retries = 3, delay = 500): Promise<any> {
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json'
            }
          })
        }
      );

      // If rate limited or service overloaded, retry
      if (response.status === 429 || response.status === 503) {
        if (i === retries - 1) {
          throw new Error(`Gemini API returned status ${response.status} after ${retries} attempts`);
        }
        console.warn(`[Classifier] Gemini API status ${response.status}, retrying in ${delay}ms... (Attempt ${i + 1}/${retries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
        delay *= 2;
        continue;
      }

      if (!response.ok) {
        throw new Error(`Gemini API error status: ${response.status}`);
      }

      const json = await response.json();
      return json;
    } catch (err: any) {
      if (i === retries - 1) {
        throw err;
      }
      console.warn(`[Classifier] Gemini API call failed: ${err.message}, retrying in ${delay}ms... (Attempt ${i + 1}/${retries})`);
      await new Promise(resolve => setTimeout(resolve, delay));
      delay *= 2;
    }
  }
}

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

// GET /api/ingredients/classify/all - Get all community-learned classifications
router.get('/classify/all', async (req: Request, res: Response) => {
  try {
    const list = await db.getAllClassifications();
    res.json({ success: true, data: list });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/ingredients/classify - Semantic AI classification using Gemini API
router.get('/classify', async (req: Request, res: Response) => {
  const name = req.query.name as string;
  if (!name) {
    return res.status(400).json({ success: false, error: 'Name parameter is required' });
  }

  const cleanedName = name.trim().toLowerCase();

  try {
    // 1. Check database dictionary/cache first
    const cached = await db.getClassification(cleanedName);
    if (cached) {
      return res.json({
        success: true,
        source: 'database',
        data: cached
      });
    }
  } catch (dbErr: any) {
    console.warn('[Classifier DB Error]', dbErr.message);
    // Continue if DB lookup fails
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    // Graceful fallback to server-side parser if key is not configured
    const fallback = parseFallback(cleanedName);
    return res.json({
      success: true,
      source: 'fallback',
      data: fallback
    });
  }

  try {
    const prompt = `You are an expert Thai food ingredients parser. Analyze the ingredient name: "${cleanedName}" and return a JSON object with:
{
  "category": "Dairy" | "Meat" | "Seafood" | "Fruits" | "Vegetables" | "Frozen" | "Pantry",
  "unit": string (default unit for this ingredient in Thai cooking, e.g., "ฟอง", "กรัม", "หัว", "ชิ้น", "ขวด"),
  "expiryDays": number (expected shelf life in days under refrigeration or standard storage)
}
Respond ONLY with the raw JSON object. Do not include markdown code block syntax (like \`\`\`json).`;

    let json;
    let text;
    let usedModel = 'gemini-2.5-flash';

    try {
      // 1. Try calling Gemini 2.5 Flash
      json = await callGeminiWithRetry(prompt, apiKey, 'gemini-2.5-flash');
      text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    } catch (firstErr: any) {
      console.warn(`[Classifier] gemini-2.5-flash failed: ${firstErr.message}. Trying backup model gemini-flash-latest...`);
      // 2. Backup try with gemini-flash-latest
      usedModel = 'gemini-flash-latest';
      json = await callGeminiWithRetry(prompt, apiKey, 'gemini-flash-latest');
      text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    }
    
    if (!text) {
      throw new Error('Empty response from Gemini API');
    }

    // Clean up potential markdown formatting if model didn't follow instruction
    let cleanedText = text.trim();
    if (cleanedText.startsWith('```')) {
      cleanedText = cleanedText.replace(/^```(json)?/, '').replace(/```$/, '').trim();
    }

    const parsedData = JSON.parse(cleanedText);
    const category = parsedData.category || 'Pantry';
    const unit = parsedData.unit || 'ชิ้น';
    const expiryDays = parseInt(parsedData.expiryDays) || 7;

    res.json({
      success: true,
      source: 'gemini',
      data: {
        category,
        unit,
        expiryDays
      }
    });
  } catch (error: any) {
    console.warn('[Classifier] Gemini API call failed, using fallback:', error.message);
    const fallback = parseFallback(cleanedName);
    res.json({
      success: true,
      source: 'fallback_error',
      data: fallback
    });
  }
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

    // Auto-learn vocabulary in database if it is a new word (background task)
    try {
      const cleanedName = name.trim().toLowerCase();
      
      // Calculate expiry days from expiryDate and today's date
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const targetDate = new Date(expiryDate);
      targetDate.setHours(0, 0, 0, 0);
      const diffTime = targetDate.getTime() - today.getTime();
      const expiryDays = Math.max(0, Math.round(diffTime / (1000 * 60 * 60 * 24))) || 7;

      // Save user-finalized entry directly to the vocabulary dictionary database
      db.saveClassification(cleanedName, category, unit, expiryDays, 'user_add')
        .catch(err => {
          console.warn('[Classifier Auto-Learn Save failed]', err.message);
        });
    } catch (learnErr: any) {
      console.warn('[Classifier Auto-Learn Error]', learnErr.message);
    }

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
