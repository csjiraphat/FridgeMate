import { Router, Request, Response } from 'express';
import { getDatabase } from '../db';
import { parseFallback } from '../utils/fallbackParser';
import multer from 'multer';
import { Jimp } from 'jimp';
import jsQR from 'jsqr';
import { 
  RGBLuminanceSource, 
  BinaryBitmap, 
  HybridBinarizer, 
  MultiFormatReader,
  DecodeHintType
} from '@zxing/library';

const router = Router();
const db = getDatabase();
const upload = multer({ storage: multer.memoryStorage() });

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

// Helper function to decode barcode/QR code using Gemini multimodal capability with retries
async function decodeBarcodeWithGemini(imageBuffer: Buffer, mimeType: string, apiKey: string, retries = 3, delay = 500): Promise<string | null> {
  const base64Data = imageBuffer.toString('base64');
  const prompt = `Analyze this image. Locate the barcode (e.g. EAN-13, EAN-8, UPC, Code 128, etc.) or QR code and read/decode it. 
Return ONLY the decoded digits or text of the barcode/QR code. 
Do not include any spaces, letters, explanation, or other text.
If there is no readable barcode or QR code, reply with 'NO_CODE'.`;

  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            contents: [{
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType: mimeType,
                    data: base64Data
                  }
                }
              ]
            }]
          })
        }
      );

      if (response.status === 429 || response.status === 503) {
        if (i === retries - 1) {
          throw new Error(`Gemini API returned status ${response.status} after ${retries} attempts`);
        }
        console.warn(`[Gemini Scanner] Gemini API status ${response.status}, retrying in ${delay}ms... (Attempt ${i + 1}/${retries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
        delay *= 2;
        continue;
      }

      if (!response.ok) {
        throw new Error(`Gemini API error status: ${response.status}`);
      }

      const json = await response.json();
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
      
      // Clean potential markdown or spacing (remove backticks, quotes, whitespace)
      const cleanedText = text.replace(/[\s\r\n`'"]/g, '');
      
      if (cleanedText && cleanedText !== 'NO_CODE' && cleanedText.length >= 4) {
        console.log(`[Gemini Scanner] Successfully decoded barcode via Gemini: ${cleanedText}`);
        return cleanedText;
      }
      return null;
    } catch (err: any) {
      if (i === retries - 1) {
        console.warn('[Gemini Scanner] Error reading barcode with Gemini:', err.message);
        return null;
      }
      console.warn(`[Gemini Scanner] Gemini API call failed: ${err.message}, retrying in ${delay}ms... (Attempt ${i + 1}/${retries})`);
      await new Promise(resolve => setTimeout(resolve, delay));
      delay *= 2;
    }
  }
  return null;
}

// Helper function to decode barcode using @zxing/library
// Tries HybridBinarizer first, then GlobalHistogramBinarizer (handles uneven lighting better)
function decodeBarcodeZXing(image: any): string | null {
  try {
    const { width, height } = image.bitmap;
    const rawData = image.bitmap.data;
    const len = width * height;
    const luminances = new Uint8ClampedArray(len);
    
    for (let i = 0; i < len; i++) {
      const r = rawData[i * 4];
      const g = rawData[i * 4 + 1];
      const b = rawData[i * 4 + 2];
      luminances[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    const source = new RGBLuminanceSource(luminances, width, height);

    // Explicitly tell ZXing which formats to look for — improves accuracy significantly
    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      3,  // EAN_13
      4,  // EAN_8
      12, // UPC_A
      13, // UPC_E
      1,  // CODE_39
      2,  // CODE_128
    ]);
    hints.set(DecodeHintType.TRY_HARDER, true);
    
    const reader = new MultiFormatReader();
    reader.setHints(hints);

    // Attempt 1: HybridBinarizer (better for sharp, high-contrast images)
    try {
      const bitmap = new BinaryBitmap(new HybridBinarizer(source));
      return reader.decode(bitmap).getText();
    } catch (_) {}

    // Attempt 2: GlobalHistogramBinarizer (better for images with uneven lighting / glare)
    const { GlobalHistogramBinarizer } = require('@zxing/library');
    const bitmap2 = new BinaryBitmap(new GlobalHistogramBinarizer(source));
    return reader.decode(bitmap2).getText();

  } catch (err) {
    return null;
  }
}

// POST /api/ingredients/scan-image - Scan QR or Barcode from uploaded image file
router.post('/scan-image', upload.single('image'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'กรุณาอัปโหลดรูปภาพ' });
    }

    // Load the image using Jimp
    const image = await Jimp.read(req.file.buffer);

    // Pass 1: Try decoding the raw image directly (Fast path)
    const qrCodeRaw = jsQR(new Uint8ClampedArray(image.bitmap.data), image.bitmap.width, image.bitmap.height);
    if (qrCodeRaw && qrCodeRaw.data && qrCodeRaw.data.trim()) {
      console.log('[Scan Image] Pass 1 (raw QR): decoded');
      return res.json({ success: true, data: qrCodeRaw.data.trim() });
    }
    const barcodeRaw = decodeBarcodeZXing(image);
    if (barcodeRaw && barcodeRaw.trim()) {
      console.log('[Scan Image] Pass 1 (raw ZXing): decoded');
      return res.json({ success: true, data: barcodeRaw.trim() });
    }

    // Pass 2: Grayscale + Contrast boost (repairs blurry / low-contrast barcodes)
    const processedImage = image.clone();
    processedImage.greyscale().contrast(0.5);

    const qrCodeProcessed = jsQR(
      new Uint8ClampedArray(processedImage.bitmap.data),
      processedImage.bitmap.width,
      processedImage.bitmap.height
    );
    if (qrCodeProcessed && qrCodeProcessed.data && qrCodeProcessed.data.trim()) {
      console.log('[Scan Image] Pass 2 (greyscale QR): decoded');
      return res.json({ success: true, data: qrCodeProcessed.data.trim() });
    }

    const barcodeProcessed = decodeBarcodeZXing(processedImage);
    if (barcodeProcessed && barcodeProcessed.trim()) {
      console.log('[Scan Image] Pass 2 (greyscale ZXing): decoded');
      return res.json({ success: true, data: barcodeProcessed.trim() });
    }

    // Pass 3: Scale up 1.5x + ultra-contrast (recovers tiny / wrinkled barcodes)
    const processedImage2 = image.clone();
    processedImage2.scale(1.5).greyscale().contrast(0.8);

    const barcodeProcessed2 = decodeBarcodeZXing(processedImage2);
    if (barcodeProcessed2 && barcodeProcessed2.trim()) {
      console.log('[Scan Image] Pass 3 (scale+ultra-contrast ZXing): decoded');
      return res.json({ success: true, data: barcodeProcessed2.trim() });
    }

    // Pass 3b: Rotate 90° — handles portrait photos with landscape barcode strips
    const rotatedImage = image.clone();
    rotatedImage.rotate(90).greyscale().contrast(0.6);

    const barcodeRotated = decodeBarcodeZXing(rotatedImage);
    if (barcodeRotated && barcodeRotated.trim()) {
      console.log('[Scan Image] Pass 3b (rotated ZXing): decoded');
      return res.json({ success: true, data: barcodeRotated.trim() });
    }

    const qrRotated = jsQR(
      new Uint8ClampedArray(rotatedImage.bitmap.data),
      rotatedImage.bitmap.width,
      rotatedImage.bitmap.height
    );
    if (qrRotated && qrRotated.data && qrRotated.data.trim()) {
      console.log('[Scan Image] Pass 3b (rotated QR): decoded');
      return res.json({ success: true, data: qrRotated.data.trim() });
    }

    // Pass 4: Gemini Vision as absolute last resort — only called when all local passes fail
    // This conserves quota: only fires for difficult/blurry real-world photos
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      console.log('[Scan Image] Local passes exhausted, trying Gemini Vision fallback...');
      const geminiCode = await decodeBarcodeWithGemini(req.file.buffer, req.file.mimetype, apiKey);
      if (geminiCode && geminiCode.trim()) {
        console.log(`[Scan Image] Pass 4 (Gemini Vision): decoded → ${geminiCode.trim()}`);
        return res.json({ success: true, data: geminiCode.trim() });
      }
    }

    return res.status(400).json({ 
      success: false, 
      error: 'ไม่พบ QR Code หรือบาร์โค้ดในรูปภาพ กรุณาถ่ายภาพให้เห็นรหัสได้ชัดเจนและมีแสงสว่างเพียงพอ หรือป้อนข้อมูลด้วยตนเอง' 
    });

  } catch (error: any) {
    console.error('[Scan Image] Error decoding code:', error.message);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการประมวลผลรูปภาพ' });
  }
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

  // 2. Try Local Rule-based Parser (parseFallback) as primary matching source before calling AI
  const localParsed = parseFallback(cleanedName);
  
  // If localParsed successfully matched a specific food category (not the default 'Pantry' with 7 days)
  // we can use it immediately without invoking Gemini, saving API quota.
  const isSpecificMatch = localParsed.category !== 'Pantry' || localParsed.expiryDays !== 7;
  
  if (isSpecificMatch) {
    console.log(`[Classifier] Local match found for "${cleanedName}":`, localParsed);
    // Cache it to database so next time it hits step 1 fast cache
    try {
      await db.saveClassification(cleanedName, localParsed.category, localParsed.unit, localParsed.expiryDays, 'local_rules');
    } catch (dbErr: any) {
      console.warn('[Classifier DB Cache Error]', dbErr.message);
    }
    
    return res.json({
      success: true,
      source: 'local_rules',
      data: localParsed
    });
  }

  // 3. Fallback to Gemini AI only if local rules couldn't identify a specific category
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.json({
      success: true,
      source: 'fallback_default',
      data: localParsed // Return the default Pantry 7-day fallback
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

// GET /api/ingredients/lookup-barcode - Identify barcode using Gemini AI fallback
router.get('/lookup-barcode', async (req: Request, res: Response) => {
  const barcode = req.query.barcode as string;
  if (!barcode) {
    return res.status(400).json({ success: false, error: 'Barcode parameter is required' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(404).json({ success: false, error: 'API key not configured' });
  }

  try {
    const prompt = `You are a Thai retail product database. Identify the food/beverage product sold in Thailand associated with the EAN-13/UPC/EAN-8 barcode: "${barcode}".
Return a JSON object in this format:
{
  "name": string (product name in Thai with brand and size/volume if possible, e.g. "นมสดพาสเจอร์ไรส์รสจืด เมจิ 830 มล"),
  "category": "Dairy" | "Meat" | "Seafood" | "Fruits" | "Vegetables" | "Frozen" | "Pantry",
  "unit": string (typical packaging unit in Thai, e.g. "ขวด", "กล่อง", "ซอง", "ชิ้น"),
  "expiryDays": number (expected refrigerator/pantry shelf life in days from purchase)
}
If you absolutely cannot identify it or are unsure, return {"name": ""}.
Respond ONLY with the raw JSON object. Do not include markdown code block syntax (like \`\`\`json).`;

    let json;
    let text;
    
    try {
      json = await callGeminiWithRetry(prompt, apiKey, 'gemini-2.5-flash');
      text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    } catch (err: any) {
      console.warn(`[Barcode Lookup] gemini-2.5-flash failed: ${err.message}. Trying backup model gemini-flash-latest...`);
      json = await callGeminiWithRetry(prompt, apiKey, 'gemini-flash-latest');
      text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    }

    if (!text) {
      throw new Error('Empty response from Gemini API');
    }

    let cleanedText = text.trim();
    if (cleanedText.startsWith('```')) {
      cleanedText = cleanedText.replace(/^```(json)?/, '').replace(/```$/, '').trim();
    }

    const parsedData = JSON.parse(cleanedText);
    if (!parsedData.name) {
      return res.status(404).json({ success: false, error: 'ไม่พบข้อมูลสินค้านี้ในระบบ' });
    }

    const category = parsedData.category || 'Pantry';
    const unit = parsedData.unit || 'ชิ้น';
    const expiryDays = parseInt(parsedData.expiryDays) || 7;

    // Calculate default expiry date
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + expiryDays);

    res.json({
      success: true,
      data: {
        name: parsedData.name,
        category,
        quantity: 1,
        unit,
        expiryDate: expiryDate.toISOString().split('T')[0]
      }
    });
  } catch (error: any) {
    console.warn('[Barcode Lookup] Gemini API call failed:', error.message);
    res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการค้นหาข้อมูลสินค้า' });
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
    const action = (req.query.action as string) || (req.body.action as string) || undefined;
    const success = await db.deleteIngredient(id, action);
    if (!success) {
      return res.status(404).json({ success: false, error: 'Ingredient not found' });
    }
    res.json({ success: true, message: 'Ingredient removed' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/ingredients/expired - Fetch expired history
router.get('/expired', async (req: Request, res: Response) => {
  try {
    const userId = (req.query.userId as string) || 'e5b152bc-44eb-4100-8f92-b43b3558832a';
    const items = await db.getExpiredIngredients(userId);
    res.json({ success: true, data: items });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE /api/ingredients/expired/all - Clear expired history
router.delete('/expired/all', async (req: Request, res: Response) => {
  try {
    const userId = (req.query.userId as string) || 'e5b152bc-44eb-4100-8f92-b43b3558832a';
    await db.clearAllExpiredIngredients(userId);
    res.json({ success: true, message: 'Expired ingredients history cleared' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE /api/ingredients/expired/:id - Clear single expired log
router.delete('/expired/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const success = await db.deleteExpiredIngredient(id);
    if (!success) {
      return res.status(404).json({ success: false, error: 'Expired log not found' });
    }
    res.json({ success: true, message: 'Expired log removed' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
