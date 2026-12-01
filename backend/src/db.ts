import { normalizeAuditLog, AuditCategory, AuditSeverity } from './utils/auditLog';
import { Pool } from 'pg';
import { createHash } from 'node:crypto';
import * as fs from 'fs';
import * as path from 'path';

// Define structures
export interface User {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  role: string; // 'user' หรือ 'admin'
  is_banned: boolean; // สถานะการแบน
  requires_password_change: boolean; // บังคับเปลี่ยนรหัสผ่านหรือไม่
  created_at: string;
  updated_at: string;
}

export interface Ingredient {
  id: string;
  user_id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  expiry_date: string;
  days_left?: number;
  added_at: string;
  updated_at: string;
}

export interface Recipe {
  id: string;
  title: string;
  prep_time: string;
  difficulty: string;
  instructions: string[];
  image_url?: string;
  created_by?: string;
  is_global: boolean;
  is_active: boolean; // สถานะเปิด/ปิดสูตรอาหาร
  is_favorite?: boolean;
  ingredients?: { name: string; amount: string }[];
}

export interface AuditLog {
  id: string;
  admin_email: string; // Legacy actor field, retained for compatibility
  actor_email?: string;
  target_email?: string | null;
  category?: AuditCategory;
  severity?: AuditSeverity;
  action: string;
  details: string;
  created_at: string;
}

export interface ExpiredIngredient {
  id: string;
  user_id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  expiry_date: string;
  expired_at: string;
}



// Default global recipes
const DEFAULT_RECIPES: Recipe[] = [
  {
    id: 'rec-1',
    title: 'ผัดผักบุ้งไฟแดง',
    prep_time: '10 นาที',
    difficulty: 'ง่าย',
    instructions: [
      'ล้างผักบุ้งให้สะอาด หั่นเป็นท่อนๆ เตรียมไว้',
      'ตำกระเทียมและพริกขี้หนูพอหยาบ ใส่ลงบนผักบุ้งพร้อมเต้าเจี้ยว ซอสหอยนางรม ซีอิ๊วขาว และน้ำตาลทราย',
      'ตั้งกระทะไฟแรงจัด ใส่น้ำมันพืชจนร้อนควันขึ้น',
      'เทผักบุ้งและเครื่องปรุงทั้งหมดลงในกระทะพร้อมกัน ผัดเร็วๆ ประมาณ 15-30 วินาทีแล้วตักขึ้นทันที'
    ],
    is_global: true,
    is_active: true,
    ingredients: [
      { name: 'ผักบุ้ง', amount: '1 กำ' },
      { name: 'กระเทียม', amount: '5 กลีบ' },
      { name: 'พริกขี้หนู', amount: '5 เม็ด' },
      { name: 'เต้าเจี้ยว', amount: '1 ช้อนโต๊ะ' },
      { name: 'ซอสหอยนางรม', amount: '1 ช้อนโต๊ะ' }
    ]
  },
  {
    id: 'rec-2',
    title: 'แกงจืดเต้าหู้หมูสับ',
    prep_time: '20 นาที',
    difficulty: 'ง่าย',
    instructions: [
      'ปรุงรสหมูสับด้วยซีอิ๊วขาวและพริกไทย ปั้นเป็นก้อนกลมเล็กๆ',
      'ต้มน้ำซุปในหม้อจนเดือด ใส่ผักกาดขาวและแครอทลงไปต้มจนเริ่มนิ่ม',
      'ใส่หมูสับปั้นก้อนลงไป ต้มต่อจนหมูสุกลอยขึ้นมา',
      'ใส่เต้าหู้หลอดที่หั่นเป็นชิ้น โรยผักชี ต้นหอม และกระเทียมเจียว ปรุงรสตามชอบแล้วปิดไฟ'
    ],
    is_global: true,
    is_active: true,
    ingredients: [
      { name: 'หมูสับ', amount: '150 กรัม' },
      { name: 'เต้าหู้หลอด', amount: '1 หลอด' },
      { name: 'ผักกาดขาว', amount: '3 ใบ' },
      { name: 'แครอท', amount: '1/2 หัว' },
      { name: 'ผักชี', amount: '1 ต้น' }
    ]
  },
  {
    id: 'rec-3',
    title: 'ไข่เจียวหมูสับสมุนไพร',
    prep_time: '12 นาที',
    difficulty: 'ง่าย',
    instructions: [
      'ตอกไข่ใส่ชาม ใส่หมูสับ ต้นหอมซอย พริกไทยป่น ซอสปรุงรส และน้ำปลา ตีผสมให้เข้ากัน',
      'ตั้งกระทะใส่น้ำมันพืช รอจนร้อนปานกลางค่อนไปทางแรง',
      'เทไข่เจียวลงทอดจนฟูเหลืองอร่ามทั้งสองด้าน ตักใส่จานซับน้ำมัน'
    ],
    is_global: true,
    is_active: true,
    ingredients: [
      { name: 'ไข่ไก่', amount: '3 ฟอง' },
      { name: 'หมูสับ', amount: '80 กรัม' },
      { name: 'ต้นหอม', amount: '1 ต้น' },
      { name: 'ซอสปรุงรส', amount: '1 ช้อนชา' }
    ]
  },
  {
    id: 'rec-4',
    title: 'แซลมอนย่างซีอิ๊ว',
    prep_time: '15 นาที',
    difficulty: 'ปานกลาง',
    instructions: [
      'โรยเกลือและพริกไทยดำป่นบางๆ บนเนื้อปลาแซลมอนทั้งสองด้าน',
      'ผสมโชยุ มิริน และน้ำตาลทรายในถ้วยเล็ก เตรียมไว้',
      'ตั้งกระทะเทฟลอนไฟกลางค่อนข้างอ่อน นำแซลมอนลงย่างเริ่มจากด้านหนัง ย่างด้านละ 3-4 นาทีจนสุก',
      'ราดซอสซีอิ๊วที่ผสมไว้ลงไปในกระทะ รอให้ซอสเดือดเคลือบตัวปลาแล้วตักเสิร์ฟ'
    ],
    is_global: true,
    is_active: true,
    ingredients: [
      { name: 'แซลมอน', amount: '1 ชิ้น' },
      { name: 'โชยุ', amount: '2 ช้อนโต๊ะ' },
      { name: 'น้ำตาลทราย', amount: '1 ช้อนชา' },
      { name: 'เลมอน', amount: '1 ซีก' }
    ]
  }
];

type PasswordVersion = Pick<User, 'email' | 'password_hash'>;
type GuestRecords = { ingredients: Ingredient[]; recipes: Recipe[] };

function importedId(userId: string, guestItemId: string): string {
  const hex = createHash('sha256').update(userId).update(':').update(guestItemId).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

// Database interface
export interface IDatabase {
  // User Auth Methods
  createUser(email: string, passwordHash: string, name: string): Promise<User>;
  findUserByEmail(email: string): Promise<User | null>;
  findUserById(id: string): Promise<User | null>;
  updateUser(id: string, email: string, name: string): Promise<User>;
  resetUserPassword(id: string, passwordHash: string, requiresPasswordChange?: boolean, expected?: PasswordVersion): Promise<boolean>;

  // Ingredients Methods
  getIngredients(userId: string): Promise<Ingredient[]>;
  addIngredient(userId: string, name: string, category: string, quantity: number, unit: string, expiryDate: string): Promise<Ingredient>;
  updateIngredient(userId: string, id: string, name: string, category: string, quantity: number, unit: string, expiryDate: string): Promise<Ingredient | undefined>;
  deleteIngredient(userId: string, id: string, action?: string): Promise<boolean>;

  // Expired History Methods
  getExpiredIngredients(userId: string): Promise<ExpiredIngredient[]>;
  addExpiredIngredient(userId: string, name: string, category: string, quantity: number, unit: string, expiryDate: string): Promise<ExpiredIngredient>;
  deleteExpiredIngredient(userId: string, id: string): Promise<boolean>;
  clearAllExpiredIngredients(userId: string): Promise<boolean>;

  // Recipes Methods
  getRecipes(userId: string): Promise<Recipe[]>;
  getDisabledRecipes(): Promise<Recipe[]>;
  toggleFavoriteRecipe(userId: string, recipeId: string): Promise<boolean>;
  addCustomRecipe(userId: string, title: string, prepTime: string, difficulty: string, instructions: string[], ingredients: { name: string; amount: string }[], isGlobal?: boolean, imageUrl?: string): Promise<Recipe>;
  updateCustomRecipe(recipeId: string, title: string, prepTime: string, difficulty: string, instructions: string[], ingredients: { name: string; amount: string }[], imageUrl?: string | null): Promise<Recipe>;
  getAiUsageCount(userId: string): Promise<number>;
  getAiUsageCountByIpHash(ipHash: string): Promise<number>;
  logAiUsage(userId: string, ipHash?: string): Promise<void>;
  clearGuestData(): Promise<void>;
  importGuestData(sourceId: string, userId: string): Promise<void>;

  // Admin Controls Methods
  getAllUsers(): Promise<User[]>;
  setUserBanStatus(userId: string, isBanned: boolean): Promise<boolean>;
  deleteUser(userId: string): Promise<boolean>;
  setRecipeActiveStatus(recipeId: string, isActive: boolean): Promise<boolean>;
  deleteRecipe(recipeId: string): Promise<boolean>;
  getAdminStats(): Promise<{ totalUsers: number; disabledRecipesCount: number; totalRecipes: number; bannedUsersCount: number }>;

  
  // Audit Logs Methods
  addAuditLog(adminEmail: string, action: string, details: string, targetEmail?: string | null): Promise<boolean>;
  getAuditLogs(): Promise<AuditLog[]>;

  // Classification Caching Methods
  getClassification(name: string): Promise<{ category: string; unit: string; expiryDays: number } | null>;
  saveClassification(name: string, category: string, unit: string, expiryDays: number, source: string): Promise<void>;
  getAllClassifications(): Promise<{ name: string; category: string; unit: string; expiryDays: number }[]>;
}


// PostgreSQL Implementation
class PostgresDatabase implements Omit<IDatabase, 'importGuestData'> {
  private pool: Pool;
  private auditLogReady: Promise<void>;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
    console.log('[Database] Initialized PostgreSQL connection pool');
    this.auditLogReady = this.initAuditLogTable();
    this.auditLogReady.catch(err => {
      console.error('[Database] Failed to initialize audit_logs table:', err.message);
    });
    this.initUserTableUpdates().catch(err => {
      console.error('[Database] Failed to run user table updates:', err.message);
    });
    this.initIngredientDictionaryTable().catch(err => {
      console.error('[Database] Failed to initialize ingredient_dictionary table:', err.message);
    });
    this.initExpiredIngredientsTable().catch(err => {
      console.error('[Database] Failed to initialize expired_ingredients table:', err.message);
    });
    this.initAiUsageLogsTable().catch(err => {
      console.error('[Database] Failed to initialize ai_usage_logs table:', err.message);
    });
  }

  private async initExpiredIngredientsTable() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS expired_ingredients (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL,
        quantity NUMERIC(10, 2) NOT NULL DEFAULT 1.00,
        unit VARCHAR(50) NOT NULL,
        expiry_date DATE NOT NULL,
        expired_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('[Database] Checked/created expired_ingredients table successfully');
  }

  private async initIngredientDictionaryTable() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS ingredient_dictionary (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name VARCHAR(255) UNIQUE NOT NULL,
        category VARCHAR(100) NOT NULL,
        unit VARCHAR(50) NOT NULL,
        expiry_days INTEGER NOT NULL,
        source VARCHAR(50) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('[Database] Checked/created ingredient_dictionary table successfully');
  }

  private async initAuditLogTable() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        admin_email VARCHAR(255) NOT NULL,
        action VARCHAR(100) NOT NULL,
        details TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await this.pool.query(`
      ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS actor_email VARCHAR(255);
      ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS target_email VARCHAR(255);
      ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS category VARCHAR(50);
    `);
    console.log('[Database] Checked/created audit_logs table successfully');
  }

  private async initUserTableUpdates() {
    try {
      await this.pool.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS requires_password_change BOOLEAN NOT NULL DEFAULT FALSE;
      `);
      console.log('[Database] Checked/updated users table for requires_password_change successfully');
    } catch (err: any) {
      console.error('[Database] Failed to initialize user table updates:', err.message);
    }
  }

  // User Auth
  // User Auth
  async createUser(email: string, passwordHash: string, name: string): Promise<User> {
    const res = await this.pool.query(
      `INSERT INTO users (email, password_hash, name, role, is_banned, requires_password_change) 
       VALUES ($1, $2, $3, 'user', FALSE, FALSE) 
       RETURNING *`,
      [email.toLowerCase().trim(), passwordHash, name]
    );
    return res.rows[0];
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const res = await this.pool.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase().trim()]);
    return res.rows.length > 0 ? res.rows[0] : null;
  }

  async findUserById(id: string): Promise<User | null> {
    const res = await this.pool.query('SELECT * FROM users WHERE id = $1', [id]);
    return res.rows.length > 0 ? res.rows[0] : null;
  }

  async updateUser(id: string, email: string, name: string): Promise<User> {
    const res = await this.pool.query(
      `UPDATE users 
       SET email = $1, name = $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $3 
       RETURNING *`,
      [email.toLowerCase().trim(), name, id]
    );
    return res.rows[0];
  }

  async resetUserPassword(id: string, passwordHash: string, requiresPasswordChange = false, expected?: PasswordVersion): Promise<boolean> {
    const res = await this.pool.query(
      'UPDATE users SET password_hash = $1, requires_password_change = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3 AND ($4::text IS NULL OR (password_hash = $4 AND email = $5 AND NOT is_banned))',
      [passwordHash, requiresPasswordChange, id, expected?.password_hash ?? null, expected?.email ?? null]
    );
    return (res.rowCount ?? 0) > 0;
  }

  // Ingredients
  async getIngredients(userId: string): Promise<Ingredient[]> {
    const res = await this.pool.query(
      'SELECT *, (expiry_date::date - CURRENT_DATE)::integer as days_left FROM ingredients WHERE user_id = $1 ORDER BY expiry_date ASC',
      [userId]
    );
    return res.rows;
  }

  async addIngredient(userId: string, name: string, category: string, quantity: number, unit: string, expiryDate: string): Promise<Ingredient> {
    const res = await this.pool.query(
      `INSERT INTO ingredients (user_id, name, category, quantity, unit, expiry_date) 
       VALUES ($1, $2, $3, $4, $5, $6) 
       RETURNING *, (expiry_date::date - CURRENT_DATE)::integer as days_left`,
      [userId, name, category, quantity, unit, expiryDate]
    );
    return res.rows[0];
  }

  async updateIngredient(userId: string, id: string, name: string, category: string, quantity: number, unit: string, expiryDate: string): Promise<Ingredient | undefined> {
    const res = await this.pool.query(
      `UPDATE ingredients 
       SET name = $1, category = $2, quantity = $3, unit = $4, expiry_date = $5, updated_at = CURRENT_TIMESTAMP
       WHERE id::text = $6 AND user_id = $7
       RETURNING *, (expiry_date::date - CURRENT_DATE)::integer as days_left`,
      [name, category, quantity, unit, expiryDate, id, userId]
    );
    return res.rows[0];
  }

  async deleteIngredient(userId: string, id: string, action?: string): Promise<boolean> {
    if (action === 'expired') {
      const result = await this.pool.query(
        `WITH removed AS (
           DELETE FROM ingredients WHERE id::text = $1 AND user_id = $2 RETURNING *
         )
         INSERT INTO expired_ingredients (user_id, name, category, quantity, unit, expiry_date)
         SELECT user_id, name, category, quantity, unit, expiry_date FROM removed`,
        [id, userId]
      );
      return (result.rowCount ?? 0) > 0;
    }
    const result = await this.pool.query('DELETE FROM ingredients WHERE id::text = $1 AND user_id = $2', [id, userId]);
    return (result.rowCount ?? 0) > 0;
  }

  async getExpiredIngredients(userId: string): Promise<ExpiredIngredient[]> {
    const res = await this.pool.query(
      'SELECT id, user_id, name, category, quantity, unit, expiry_date, expired_at::text AS expired_at FROM expired_ingredients WHERE user_id = $1 ORDER BY expired_ingredients.expired_at DESC',
      [userId]
    );
    return res.rows;
  }

  async addExpiredIngredient(userId: string, name: string, category: string, quantity: number, unit: string, expiryDate: string): Promise<ExpiredIngredient> {
    const res = await this.pool.query(
      `INSERT INTO expired_ingredients (user_id, name, category, quantity, unit, expiry_date) 
       VALUES ($1, $2, $3, $4, $5, $6) 
       RETURNING *, expired_at::text as expired_at`,
      [userId, name, category, quantity, unit, expiryDate]
    );
    return res.rows[0];
  }

  async deleteExpiredIngredient(userId: string, id: string): Promise<boolean> {
    const res = await this.pool.query('DELETE FROM expired_ingredients WHERE id::text = $1 AND user_id = $2', [id, userId]);
    return (res.rowCount ?? 0) > 0;
  }

  async clearAllExpiredIngredients(userId: string): Promise<boolean> {
    const res = await this.pool.query('DELETE FROM expired_ingredients WHERE user_id = $1', [userId]);
    return (res.rowCount ?? 0) > 0;
  }

  // Recipes
  async getRecipes(userId: string): Promise<Recipe[]> {
    let recipes: Recipe[] = [];

    // Check if userId is a valid UUID
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId);

    if (userId === 'guest' || !isUuid) {
      // Guest sees only active global recipes, no favorites
      const recipesRes = await this.pool.query(
        `SELECT *, FALSE as is_favorite 
         FROM recipes 
         WHERE is_global = TRUE AND is_active = TRUE 
         ORDER BY created_at DESC`
      );
      recipes = recipesRes.rows;
    } else {
      // Check if user is admin
      const userRes = await this.pool.query('SELECT role FROM users WHERE id = $1', [userId]);
      const isAdmin = userRes.rows.length > 0 && userRes.rows[0].role === 'admin';

      let queryText = '';
      let queryParams: any[] = [];

      if (isAdmin) {
        // Admin sees everything
        queryText = `
          SELECT r.*, 
          EXISTS(SELECT 1 FROM user_favorite_recipes ufr WHERE ufr.recipe_id = r.id AND ufr.user_id = $1) as is_favorite
          FROM recipes r 
          ORDER BY r.created_at DESC`;
        queryParams = [userId];
      } else {
        // Normal users only see active global recipes OR their own custom recipes
        queryText = `
          SELECT r.*, 
          EXISTS(SELECT 1 FROM user_favorite_recipes ufr WHERE ufr.recipe_id = r.id AND ufr.user_id = $1) as is_favorite
          FROM recipes r 
          WHERE (r.is_global = TRUE AND r.is_active = TRUE) OR r.created_by = $1
          ORDER BY r.created_at DESC`;
        queryParams = [userId];
      }

      const recipesRes = await this.pool.query(queryText, queryParams);
      recipes = recipesRes.rows;
    }

    for (const r of recipes) {
      const ingRes = await this.pool.query('SELECT name, amount FROM recipe_ingredients WHERE recipe_id = $1', [r.id]);
      r.ingredients = ingRes.rows;
    }

    return recipes;
  }

  async getDisabledRecipes(): Promise<Recipe[]> {
    const recipesRes = await this.pool.query(
      `SELECT * FROM recipes WHERE is_active = FALSE ORDER BY created_at DESC`
    );
    const recipes: Recipe[] = recipesRes.rows;

    for (const recipe of recipes) {
      const ingredientsRes = await this.pool.query(
        'SELECT name, amount FROM recipe_ingredients WHERE recipe_id = $1',
        [recipe.id]
      );
      recipe.ingredients = ingredientsRes.rows;
      recipe.is_favorite = false;
    }

    return recipes;
  }

  async toggleFavoriteRecipe(userId: string, recipeId: string): Promise<boolean> {
    const checkRes = await this.pool.query(
      'SELECT 1 FROM user_favorite_recipes WHERE user_id = $1 AND recipe_id = $2',
      [userId, recipeId]
    );

    if (checkRes.rowCount && checkRes.rowCount > 0) {
      await this.pool.query('DELETE FROM user_favorite_recipes WHERE user_id = $1 AND recipe_id = $2', [userId, recipeId]);
      return false;
    } else {
      await this.pool.query('INSERT INTO user_favorite_recipes (user_id, recipe_id) VALUES ($1, $2)', [userId, recipeId]);
      return true;
    }
  }

  async addCustomRecipe(
    userId: string,
    title: string,
    prepTime: string,
    difficulty: string,
    instructions: string[],
    ingredients: { name: string; amount: string }[],
    isGlobal: boolean = false,
    imageUrl?: string
  ): Promise<Recipe> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const recipeRes = await client.query(
        `INSERT INTO recipes (title, prep_time, difficulty, instructions, created_by, is_global, is_active, image_url) 
         VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7) 
         RETURNING *`,
        [title, prepTime, difficulty, instructions, userId, isGlobal, imageUrl]
      );

      const newRecipe: Recipe = recipeRes.rows[0];
      newRecipe.ingredients = [];

      for (const ing of ingredients) {
        await client.query(
          'INSERT INTO recipe_ingredients (recipe_id, name, amount) VALUES ($1, $2, $3)',
          [newRecipe.id, ing.name, ing.amount]
        );
        newRecipe.ingredients.push({ name: ing.name, amount: ing.amount });
      }

      await client.query('COMMIT');
      newRecipe.is_favorite = false;
      return newRecipe;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async updateCustomRecipe(
    recipeId: string,
    title: string,
    prepTime: string,
    difficulty: string,
    instructions: string[],
    ingredients: { name: string; amount: string }[],
    imageUrl?: string | null
  ): Promise<Recipe> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      // 1. Update the recipe table
      let updateQuery = `
        UPDATE recipes 
        SET title = $1, prep_time = $2, difficulty = $3, instructions = $4, updated_at = CURRENT_TIMESTAMP
      `;
      const queryParams: any[] = [title, prepTime, difficulty, instructions];

      if (imageUrl !== undefined) {
        updateQuery += `, image_url = $5 WHERE id = $6 RETURNING *`;
        queryParams.push(imageUrl, recipeId);
      } else {
        updateQuery += ` WHERE id = $5 RETURNING *`;
        queryParams.push(recipeId);
      }

      const recipeRes = await client.query(updateQuery, queryParams);
      if (recipeRes.rows.length === 0) {
        throw new Error('Recipe not found');
      }

      const updatedRecipe: Recipe = recipeRes.rows[0];
      updatedRecipe.ingredients = [];

      // 2. Delete existing ingredients
      await client.query('DELETE FROM recipe_ingredients WHERE recipe_id = $1', [recipeId]);

      // 3. Re-insert new ingredients
      for (const ing of ingredients) {
        await client.query(
          'INSERT INTO recipe_ingredients (recipe_id, name, amount) VALUES ($1, $2, $3)',
          [recipeId, ing.name, ing.amount]
        );
        updatedRecipe.ingredients.push({ name: ing.name, amount: ing.amount });
      }

      await client.query('COMMIT');
      updatedRecipe.is_favorite = false;
      return updatedRecipe;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  private async initAiUsageLogsTable() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS ai_usage_logs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        ip_hash VARCHAR(64),
        used_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    try {
      await this.pool.query(`
        ALTER TABLE ai_usage_logs ADD COLUMN IF NOT EXISTS ip_hash VARCHAR(64);
      `);
    } catch (err: any) {
      console.error('[Database] Failed to alter ai_usage_logs table to add ip_hash:', err.message);
    }
    console.log('[Database] Checked/created ai_usage_logs table successfully');
  }

  async getAiUsageCount(userId: string): Promise<number> {
    const res = await this.pool.query(
      `SELECT COUNT(*)::integer as count FROM ai_usage_logs WHERE user_id = $1 AND used_at >= CURRENT_DATE`,
      [userId]
    );
    return res.rows[0]?.count || 0;
  }

  async getAiUsageCountByIpHash(ipHash: string): Promise<number> {
    const res = await this.pool.query(
      `SELECT COUNT(*)::integer as count FROM ai_usage_logs WHERE ip_hash = $1 AND used_at >= CURRENT_DATE`,
      [ipHash]
    );
    return res.rows[0]?.count || 0;
  }

  async logAiUsage(userId: string, ipHash?: string): Promise<void> {
    await this.pool.query(
      `INSERT INTO ai_usage_logs (user_id, ip_hash) VALUES ($1, $2)`,
      [userId, ipHash || null]
    );
  }

  async clearGuestData(): Promise<void> {
    // Guest data exists in MockDatabase, so this is a no-op for Postgres database.
  }

  async receiveGuestRecords(userId: string, records: GuestRecords): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (const ingredient of records.ingredients) {
        await client.query(
          `INSERT INTO ingredients (id, user_id, name, category, quantity, unit, expiry_date)
           VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING`,
          [importedId(userId, ingredient.id), userId, ingredient.name, ingredient.category,
            ingredient.quantity, ingredient.unit, ingredient.expiry_date]
        );
      }
      for (const recipe of records.recipes) {
        const id = importedId(userId, recipe.id);
        const inserted = await client.query(
          `INSERT INTO recipes (id, created_by, title, prep_time, difficulty, instructions, is_global, is_active, image_url)
           VALUES ($1, $2, $3, $4, $5, $6, FALSE, TRUE, $7) ON CONFLICT (id) DO NOTHING`,
          [id, userId, recipe.title, recipe.prep_time, recipe.difficulty, recipe.instructions, recipe.image_url]
        );
        if (inserted.rowCount) {
          for (const { name, amount } of recipe.ingredients ?? []) {
            await client.query('INSERT INTO recipe_ingredients (recipe_id, name, amount) VALUES ($1, $2, $3)', [id, name, amount]);
          }
        }
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // Admin Controls Methods
  async getAllUsers(): Promise<User[]> {
    const res = await this.pool.query("SELECT id, email, name, role, is_banned, created_at, updated_at FROM users WHERE role != 'admin' ORDER BY created_at DESC");
    return res.rows;
  }

  async setUserBanStatus(userId: string, isBanned: boolean): Promise<boolean> {
    const res = await this.pool.query(
      "UPDATE users SET is_banned = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2",
      [isBanned, userId]
    );
    return (res.rowCount ?? 0) > 0;
  }

  async deleteUser(userId: string): Promise<boolean> {
    const res = await this.pool.query("DELETE FROM users WHERE id = $1", [userId]);
    return (res.rowCount ?? 0) > 0;
  }

  async setRecipeActiveStatus(recipeId: string, isActive: boolean): Promise<boolean> {
    const res = await this.pool.query(
      "UPDATE recipes SET is_active = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2",
      [isActive, recipeId]
    );
    return (res.rowCount ?? 0) > 0;
  }

  async deleteRecipe(recipeId: string): Promise<boolean> {
    const res = await this.pool.query("DELETE FROM recipes WHERE id = $1", [recipeId]);
    return (res.rowCount ?? 0) > 0;
  }

  async getAdminStats(): Promise<{ totalUsers: number; disabledRecipesCount: number; totalRecipes: number; bannedUsersCount: number }> {
    const usersRes = await this.pool.query("SELECT COUNT(*)::integer as count FROM users WHERE role != 'admin'");
    const disabledRecipesRes = await this.pool.query("SELECT COUNT(*)::integer as count FROM recipes WHERE is_global = TRUE AND is_active = FALSE");
    const recRes = await this.pool.query("SELECT COUNT(*)::integer as count FROM recipes WHERE is_global = TRUE");
    const bannedRes = await this.pool.query("SELECT COUNT(*)::integer as count FROM users WHERE is_banned = TRUE");
    return {
      totalUsers: usersRes.rows[0].count || 0,
      disabledRecipesCount: disabledRecipesRes.rows[0].count || 0,
      totalRecipes: recRes.rows[0].count || 0,
      bannedUsersCount: bannedRes.rows[0].count || 0
    };
  }


  async addAuditLog(adminEmail: string, action: string, details: string, targetEmail?: string | null): Promise<boolean> {
    await this.auditLogReady;
    const metadata = normalizeAuditLog({ admin_email: adminEmail, action, details, target_email: targetEmail });
    const res = await this.pool.query(
      "INSERT INTO audit_logs (admin_email, actor_email, target_email, category, action, details) VALUES ($1, $1, $2, $3, $4, $5)",
      [adminEmail, metadata.target_email, metadata.category, action, details]
    );
    return (res.rowCount ?? 0) > 0;
  }

  async getAuditLogs(): Promise<AuditLog[]> {
    await this.auditLogReady;
    const res = await this.pool.query("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100");
    return res.rows.map(log => normalizeAuditLog({
      ...log,
      // NULL metadata denotes a record written before the schema update.
      target_email: log.actor_email == null ? undefined : log.target_email,
    }));
  }

  async getClassification(name: string): Promise<{ category: string; unit: string; expiryDays: number } | null> {
    const cleaned = name.trim().toLowerCase();
    
    // 1. Exact match lookup
    const res = await this.pool.query(
      'SELECT category, unit, expiry_days as "expiryDays" FROM ingredient_dictionary WHERE name = $1',
      [cleaned]
    );
    if (res.rows.length > 0) {
      return res.rows[0];
    }

    // 2. Prefix fuzzy match (minimum 2 characters to prevent single-character spam)
    if (cleaned.length >= 2) {
      const fuzzyRes = await this.pool.query(
        'SELECT category, unit, expiry_days as "expiryDays" FROM ingredient_dictionary WHERE name LIKE $1 ORDER BY LENGTH(name) ASC LIMIT 1',
        [`${cleaned}%`]
      );
      if (fuzzyRes.rows.length > 0) {
        return fuzzyRes.rows[0];
      }
    }
    return null;
  }

  async saveClassification(name: string, category: string, unit: string, expiryDays: number, source: string): Promise<void> {
    await this.pool.query(
      `INSERT INTO ingredient_dictionary (name, category, unit, expiry_days, source)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (name) DO UPDATE 
       SET category = EXCLUDED.category, unit = EXCLUDED.unit, expiry_days = EXCLUDED.expiry_days, source = EXCLUDED.source`,
      [name.trim().toLowerCase(), category, unit, expiryDays, source]
    );
  }

  async getAllClassifications(): Promise<{ name: string; category: string; unit: string; expiryDays: number }[]> {
    const res = await this.pool.query(
      'SELECT name, category, unit, expiry_days as "expiryDays" FROM ingredient_dictionary'
    );
    return res.rows;
  }
}


// In-Memory JSON Fallback Implementation
class MockDatabase implements Omit<IDatabase, 'importGuestData'> {
  private users: User[] = [];
  private ingredients: Ingredient[] = [];
  private recipes: Recipe[] = [];
  private favorites: Set<string> = new Set();
  private auditLogs: AuditLog[] = [];
  private mockClassifications: Record<string, any> = {};
  private expiredIngredients: ExpiredIngredient[] = [];
  private aiUsageLogs: { userId: string; usedAt: string; ipHash?: string }[] = [];
  private dbPath: string;

  constructor() {
    this.dbPath = path.join(process.cwd(), 'fridge_mock_db.json');
    this.recipes = [...DEFAULT_RECIPES];
    this.loadData();
    console.log(`[Database] Initialized Local JSON database fallback at ${this.dbPath}`);
  }

  private loadData() {
    try {
      if (fs.existsSync(this.dbPath)) {
        const fileContent = fs.readFileSync(this.dbPath, 'utf8');
        const data = JSON.parse(fileContent);

        if (data.users) {
          this.users = data.users.map((u: any) => ({
            ...u,
            requires_password_change: u.requires_password_change ?? false
          }));
        }
        if (data.ingredients) this.ingredients = data.ingredients;
        if (data.recipes) {
          const customRecipes = data.recipes.filter((r: Recipe) => !r.is_global);
          const savedActiveStates = new Map<string, boolean>();
          data.recipes
            .filter((r: Recipe) => r.is_global)
            .forEach((r: Recipe) => savedActiveStates.set(r.id, r.is_active));
          const defaultRecipes = DEFAULT_RECIPES.map((recipe) => ({
            ...recipe,
            is_active: savedActiveStates.get(recipe.id) ?? recipe.is_active,
          }));
          this.recipes = [...defaultRecipes, ...customRecipes];
        }
        if (data.favorites) this.favorites = new Set(data.favorites);
        if (data.auditLogs) this.auditLogs = data.auditLogs;
        if (data.classifications) this.mockClassifications = data.classifications;
        if (data.expiredIngredients) this.expiredIngredients = data.expiredIngredients;
        if (data.aiUsageLogs) this.aiUsageLogs = data.aiUsageLogs;

      } else {
        // Initial setup
        const defaultUser: User = {
          id: 'e5b152bc-44eb-4100-8f92-b43b3558832a',
          email: 'chef@fridgemate.com',
          password_hash: '$2a$10$wN9P3PszM26r3H8VbK5sQOzYvH9hN7K92d.60t3t3F.jJ/e09t12y', // password123 hashed
          name: 'Chef Default',
          role: 'user',
          is_banned: false,
          requires_password_change: false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };
        this.users.push(defaultUser);

        // Add admin mockup user for testing in mock mode (password: admin123)
        const adminUser: User = {
          id: '99999999-9999-9999-9999-999999999999',
          email: 'admin@fridgemate.com',
          password_hash: '$2b$10$Mt26frkXg50/UNmgOa07tOSaHA7yeSQix/MLFtRQFy4eXWC.u/sTm', // admin123 hashed
          name: 'ผู้ดูแลระบบ (Admin)',
          role: 'admin',
          is_banned: false,
          requires_password_change: false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };
        this.users.push(adminUser);

        // Add banned mockup user for testing in mock mode (password: admin123)
        const bannedUser: User = {
          id: '77777777-7777-7777-7777-777777777777',
          email: 'banneduser@fridgemate.com',
          password_hash: '$2b$10$Mt26frkXg50/UNmgOa07tOSaHA7yeSQix/MLFtRQFy4eXWC.u/sTm', // admin123 hashed
          name: 'คนโดนแบน บ่นกระปอดกระแปด',
          role: 'user',
          is_banned: true,
          requires_password_change: false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };
        this.users.push(bannedUser);

        const today = new Date();
        const dateOffset = (days: number) => {
          const d = new Date(today);
          d.setDate(today.getDate() + days);
          return d.toISOString().split('T')[0];
        };

        this.ingredients = [
          {
            id: 'ing-1',
            user_id: defaultUser.id,
            name: 'นมสดพาสเจอร์ไรส์',
            category: 'Dairy',
            quantity: 1.0,
            unit: 'ขวด',
            expiry_date: dateOffset(2),
            added_at: today.toISOString(),
            updated_at: today.toISOString()
          },
          {
            id: 'ing-2',
            user_id: defaultUser.id,
            name: 'แซลมอนนอร์เวย์',
            category: 'Seafood',
            quantity: 1.0,
            unit: 'ชิ้น',
            expiry_date: dateOffset(-1),
            added_at: today.toISOString(),
            updated_at: today.toISOString()
          },
          {
            id: 'ing-3',
            user_id: defaultUser.id,
            name: 'แอปเปิ้ลฟูจิ',
            category: 'Fruits',
            quantity: 5.0,
            unit: 'ลูก',
            expiry_date: dateOffset(10),
            added_at: today.toISOString(),
            updated_at: today.toISOString()
          },
          {
            id: 'ing-4',
            user_id: defaultUser.id,
            name: 'เนื้อหมูบด',
            category: 'Meat',
            quantity: 300.0,
            unit: 'กรัม',
            expiry_date: dateOffset(3),
            added_at: today.toISOString(),
            updated_at: today.toISOString()
          }
        ];
        this.saveData();
      }
    } catch (err) {
      console.error('[Database] Error loading JSON DB file', err);
    }
  }

  private saveData(strict = false) {
    const tempPath = `${this.dbPath}.${process.pid}.tmp`;
    try {
      const dataToSave = {
        users: this.users,
        ingredients: this.ingredients,
        recipes: this.recipes,
        favorites: Array.from(this.favorites),
        auditLogs: this.auditLogs,
        classifications: this.mockClassifications,
        expiredIngredients: this.expiredIngredients,
        aiUsageLogs: this.aiUsageLogs
      };
      fs.writeFileSync(tempPath, JSON.stringify(dataToSave, null, 2), 'utf8');
      fs.renameSync(tempPath, this.dbPath);
    } catch (err) {
      try { fs.rmSync(tempPath, { force: true }); } catch {}
      if (strict) throw err;
      console.error('[Database] Error saving JSON DB file', err);
    }
  }


  // User Auth
  async createUser(email: string, passwordHash: string, name: string): Promise<User> {
    const newUser: User = {
      id: `usr-${Math.random().toString(36).substring(2, 9)}`,
      email: email.toLowerCase().trim(),
      password_hash: passwordHash,
      name,
      role: 'user',
      is_banned: false,
      requires_password_change: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    this.users.push(newUser);
    this.saveData();
    return newUser;
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const user = this.users.find(u => u.email === email.toLowerCase().trim());
    return user || null;
  }

  async findUserById(id: string): Promise<User | null> {
    const user = this.users.find(u => u.id === id);
    return user || null;
  }

  async updateUser(id: string, email: string, name: string): Promise<User> {
    const idx = this.users.findIndex(u => u.id === id);
    if (idx === -1) throw new Error('User not found');
    const updated = {
      ...this.users[idx],
      email: email.toLowerCase().trim(),
      name,
      updated_at: new Date().toISOString()
    };
    this.users[idx] = updated;
    this.saveData();
    return updated;
  }

  async resetUserPassword(id: string, passwordHash: string, requiresPasswordChange = false, expected?: PasswordVersion): Promise<boolean> {
    const idx = this.users.findIndex(u => u.id === id);
    if (idx === -1) return false;
    const user = this.users[idx];
    if (expected && (user.password_hash !== expected.password_hash || user.email !== expected.email || user.is_banned)) return false;
    this.users[idx] = {
      ...user,
      password_hash: passwordHash,
      requires_password_change: requiresPasswordChange,
      updated_at: new Date().toISOString(),
    };
    try {
      this.saveData(true);
    } catch (error) {
      this.users[idx] = user;
      throw error;
    }
    return true;
  }

  // Ingredients
  private calculateDaysLeft(expiryDateStr: string): number {
    const expiry = new Date(expiryDateStr);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    expiry.setHours(0, 0, 0, 0);
    const diffTime = expiry.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }

  async getIngredients(userId: string): Promise<Ingredient[]> {
    return this.ingredients
      .filter((ing) => ing.user_id === userId)
      .map((ing) => ({
        ...ing,
        days_left: this.calculateDaysLeft(ing.expiry_date)
      }));
  }

  async addIngredient(userId: string, name: string, category: string, quantity: number, unit: string, expiryDate: string): Promise<Ingredient> {
    const newIng: Ingredient = {
      id: `ing-${Math.random().toString(36).substring(2, 9)}`,
      user_id: userId,
      name,
      category,
      quantity,
      unit,
      expiry_date: expiryDate,
      added_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    this.ingredients.push(newIng);
    this.saveData();
    return {
      ...newIng,
      days_left: this.calculateDaysLeft(expiryDate)
    };
  }

  async updateIngredient(userId: string, id: string, name: string, category: string, quantity: number, unit: string, expiryDate: string): Promise<Ingredient | undefined> {
    const index = this.ingredients.findIndex(ing => ing.id === id && ing.user_id === userId);
    if (index === -1) return undefined;

    const updatedIng = {
      ...this.ingredients[index],
      name,
      category,
      quantity,
      unit,
      expiry_date: expiryDate,
      updated_at: new Date().toISOString()
    };
    this.ingredients[index] = updatedIng;
    this.saveData();

    return {
      ...updatedIng,
      days_left: this.calculateDaysLeft(expiryDate)
    };
  }

  async deleteIngredient(userId: string, id: string, action?: string): Promise<boolean> {
    const index = this.ingredients.findIndex(ing => ing.id === id && ing.user_id === userId);
    if (index === -1) return false;
    const [ingredient] = this.ingredients.splice(index, 1);
    if (action === 'expired') {
      await this.addExpiredIngredient(userId, ingredient.name, ingredient.category, ingredient.quantity, ingredient.unit, ingredient.expiry_date);
    } else {
      this.saveData();
    }
    return true;
  }

  async getExpiredIngredients(userId: string): Promise<ExpiredIngredient[]> {
    return this.expiredIngredients
      .filter((x) => x.user_id === userId)
      .sort((a, b) => new Date(b.expired_at).getTime() - new Date(a.expired_at).getTime());
  }

  async addExpiredIngredient(userId: string, name: string, category: string, quantity: number, unit: string, expiryDate: string): Promise<ExpiredIngredient> {
    const newExpired: ExpiredIngredient = {
      id: `exp-${Math.random().toString(36).substring(2, 9)}`,
      user_id: userId,
      name,
      category,
      quantity,
      unit,
      expiry_date: expiryDate,
      expired_at: new Date().toISOString()
    };
    this.expiredIngredients.push(newExpired);
    this.saveData();
    return newExpired;
  }

  async deleteExpiredIngredient(userId: string, id: string): Promise<boolean> {
    const initialLength = this.expiredIngredients.length;
    this.expiredIngredients = this.expiredIngredients.filter(item => item.id !== id || item.user_id !== userId);
    const deleted = this.expiredIngredients.length < initialLength;
    if (deleted) this.saveData();
    return deleted;
  }

  async clearAllExpiredIngredients(userId: string): Promise<boolean> {
    const initialLength = this.expiredIngredients.length;
    this.expiredIngredients = this.expiredIngredients.filter((x) => x.user_id !== userId);
    const cleared = this.expiredIngredients.length < initialLength;
    if (cleared) this.saveData();
    return cleared;
  }

  // Recipes
  async getRecipes(userId: string): Promise<Recipe[]> {
    const user = this.users.find(u => u.id === userId);
    const isAdmin = user?.role === 'admin';

    let filtered = this.recipes;
    if (!isAdmin) {
      filtered = this.recipes.filter(
        (r) => (r.is_global && r.is_active) || r.created_by === userId
      );
    }

    return filtered.map((r) => ({
      ...r,
      is_favorite: this.favorites.has(`${userId}:${r.id}`)
    }));
  }

  async getDisabledRecipes(): Promise<Recipe[]> {
    return this.recipes
      .filter((recipe) => !recipe.is_active)
      .map((recipe) => ({ ...recipe, is_favorite: false }));
  }

  async toggleFavoriteRecipe(userId: string, recipeId: string): Promise<boolean> {
    const favKey = `${userId}:${recipeId}`;
    if (this.favorites.has(favKey)) {
      this.favorites.delete(favKey);
      this.saveData();
      return false;
    } else {
      this.favorites.add(favKey);
      this.saveData();
      return true;
    }
  }

  async addCustomRecipe(
    userId: string,
    title: string,
    prepTime: string,
    difficulty: string,
    instructions: string[],
    ingredients: { name: string; amount: string }[],
    isGlobal: boolean = false,
    imageUrl?: string
  ): Promise<Recipe> {
    const newRecipe: Recipe = {
      id: `rec-${Math.random().toString(36).substring(2, 9)}`,
      title,
      prep_time: prepTime,
      difficulty,
      instructions,
      created_by: userId,
      is_global: isGlobal,
      is_active: true,
      is_favorite: false,
      ingredients,
      image_url: imageUrl
    };
    this.recipes.push(newRecipe);
    this.saveData();
    return newRecipe;
  }

  async updateCustomRecipe(
    recipeId: string,
    title: string,
    prepTime: string,
    difficulty: string,
    instructions: string[],
    ingredients: { name: string; amount: string }[],
    imageUrl?: string | null
  ): Promise<Recipe> {
    const idx = this.recipes.findIndex(r => r.id === recipeId);
    if (idx === -1) {
      throw new Error('Recipe not found');
    }

    const recipe = this.recipes[idx];
    const updated: Recipe = {
      ...recipe,
      title,
      prep_time: prepTime,
      difficulty,
      instructions,
      ingredients,
    };

    if (imageUrl !== undefined) {
      updated.image_url = imageUrl || undefined;
    }

    this.recipes[idx] = updated;
    this.saveData();
    return updated;
  }

  async getAiUsageCount(userId: string): Promise<number> {
    const todayStr = new Date().toISOString().split('T')[0];
    return this.aiUsageLogs.filter(log => log.userId === userId && log.usedAt.startsWith(todayStr)).length;
  }

  async getAiUsageCountByIpHash(ipHash: string): Promise<number> {
    const todayStr = new Date().toISOString().split('T')[0];
    return this.aiUsageLogs.filter(log => log.ipHash === ipHash && log.usedAt.startsWith(todayStr)).length;
  }

  async logAiUsage(userId: string, ipHash?: string): Promise<void> {
    this.aiUsageLogs.push({ userId, usedAt: new Date().toISOString(), ipHash });
    this.saveData();
  }

  async clearGuestData(): Promise<void> {
    this.ingredients = this.ingredients.filter(ing => ing.user_id !== 'guest');
    this.recipes = this.recipes.filter(rec => rec.created_by !== 'guest');
    this.saveData();
  }

  guestRecords(sourceId: string): GuestRecords {
    return {
      ingredients: this.ingredients.filter(ingredient => ingredient.user_id === sourceId),
      recipes: this.recipes.filter(recipe => !recipe.is_global && recipe.created_by === sourceId),
    };
  }

  finishGuestImport(records: GuestRecords, targetId?: string): void {
    if (!records.ingredients.length && !records.recipes.length) return;
    const ingredients = new Set(records.ingredients);
    const recipes = new Set(records.recipes);
    const previousIngredients = this.ingredients;
    const previousRecipes = this.recipes;
    if (targetId) {
      this.ingredients = this.ingredients.map(item => ingredients.has(item) ? { ...item, user_id: targetId } : item);
      this.recipes = this.recipes.map(item => recipes.has(item) ? { ...item, created_by: targetId } : item);
    } else {
      this.ingredients = this.ingredients.filter(item => !ingredients.has(item));
      this.recipes = this.recipes.filter(item => !recipes.has(item));
    }
    try {
      this.saveData(true);
    } catch (error) {
      this.ingredients = previousIngredients;
      this.recipes = previousRecipes;
      throw error;
    }
  }

  // Admin Control Methods
  async getAllUsers(): Promise<User[]> {
    return this.users.filter(u => u.role !== 'admin');
  }

  async setUserBanStatus(userId: string, isBanned: boolean): Promise<boolean> {
    const idx = this.users.findIndex(u => u.id === userId);
    if (idx === -1) return false;
    this.users[idx].is_banned = isBanned;
    this.saveData();
    return true;
  }

  async deleteUser(userId: string): Promise<boolean> {
    const initialLength = this.users.length;
    this.users = this.users.filter(u => u.id !== userId);
    // Remove user ingredients too
    this.ingredients = this.ingredients.filter(ing => ing.user_id !== userId);
    this.saveData();
    return this.users.length < initialLength;
  }

  async setRecipeActiveStatus(recipeId: string, isActive: boolean): Promise<boolean> {
    const idx = this.recipes.findIndex(r => r.id === recipeId);
    if (idx === -1) return false;
    this.recipes[idx].is_active = isActive;
    this.saveData();
    return true;
  }

  async deleteRecipe(recipeId: string): Promise<boolean> {
    const initialLength = this.recipes.length;
    this.recipes = this.recipes.filter(r => r.id !== recipeId);
    this.saveData();
    return this.recipes.length < initialLength;
  }

  async getAdminStats(): Promise<{ totalUsers: number; disabledRecipesCount: number; totalRecipes: number; bannedUsersCount: number }> {
    return {
      totalUsers: this.users.filter(u => u.role !== 'admin').length,
      disabledRecipesCount: this.recipes.filter(r => r.is_global && !r.is_active).length,
      totalRecipes: this.recipes.filter(r => r.is_global).length,
      bannedUsersCount: this.users.filter(u => u.is_banned).length
    };
  }


  async addAuditLog(adminEmail: string, action: string, details: string, targetEmail?: string | null): Promise<boolean> {
    const newLog: AuditLog = normalizeAuditLog({
      target_email: targetEmail,
      id: `log-${Math.random().toString(36).substring(2, 9)}`,
      admin_email: adminEmail,
      action,
      details,
      created_at: new Date().toISOString()
    });
    this.auditLogs.unshift(newLog);
    if (this.auditLogs.length > 100) {
      this.auditLogs = this.auditLogs.slice(0, 100);
    }
    this.saveData();
    return true;
  }

  async getAuditLogs(): Promise<AuditLog[]> {
    return this.auditLogs.map(log => normalizeAuditLog(log));
  }

  async getClassification(name: string): Promise<{ category: string; unit: string; expiryDays: number } | null> {
    const normalized = name.trim().toLowerCase();
    
    // 1. Exact match lookup
    const val = this.mockClassifications[normalized];
    if (val) {
      return { category: val.category, unit: val.unit, expiryDays: val.expiryDays };
    }

    // 2. Prefix match lookup (minimum 2 characters)
    if (normalized.length >= 2) {
      let bestMatch: string | null = null;
      for (const key of Object.keys(this.mockClassifications)) {
        if (key.startsWith(normalized)) {
          if (!bestMatch || key.length < bestMatch.length) {
            bestMatch = key;
          }
        }
      }
      if (bestMatch) {
        const matchVal = this.mockClassifications[bestMatch];
        return { category: matchVal.category, unit: matchVal.unit, expiryDays: matchVal.expiryDays };
      }
    }
    return null;
  }

  async saveClassification(name: string, category: string, unit: string, expiryDays: number, source: string): Promise<void> {
    const normalized = name.trim().toLowerCase();
    this.mockClassifications[normalized] = { category, unit, expiryDays, source };
    this.saveData();
  }

  async getAllClassifications(): Promise<{ name: string; category: string; unit: string; expiryDays: number }[]> {
    return Object.entries(this.mockClassifications).map(([name, val]: [string, any]) => ({
      name,
      category: val.category,
      unit: val.unit,
      expiryDays: val.expiryDays
    }));
  }
}


// DUAL DATABASE DELEGATOR PROXY
// Routes guest requests to Mock JSON DB and member requests to PostgreSQL DB
class DualDatabase implements IDatabase {
  private pgDb: PostgresDatabase | null = null;
  private mockDb: MockDatabase;

  constructor(connectionString: string | undefined) {
    this.mockDb = new MockDatabase();
    if (connectionString) {
      try {
        this.pgDb = new PostgresDatabase(connectionString);
        console.log('[DualDatabase] Postgres Database connected and set for Members.');
      } catch (err) {
        console.warn('[DualDatabase] Failed to connect to Postgres. Members will use Mock DB fallback.', err);
      }
    } else {
      console.log('[DualDatabase] No DATABASE_URL specified. All operations will use Mock DB.');
    }
  }

  // Helper to determine which database service to use based on userId or itemId format
  private getActiveDb(userId: string): Omit<IDatabase, 'importGuestData'> {
    if (this.pgDb && userId !== 'guest' && !userId.startsWith('guest-') && !userId.startsWith('usr-') && userId !== '') {
      return this.pgDb;
    }
    return this.mockDb;
  }

  private getActiveDbByItemId(itemId: string): Omit<IDatabase, 'importGuestData'> {
    if (['ing-', 'rec-', 'usr-', 'exp-'].some(prefix => itemId.startsWith(prefix))) {
      return this.mockDb;
    }
    return this.pgDb || this.mockDb;
  }

  // User Auth
  async createUser(email: string, passwordHash: string, name: string): Promise<User> {
    // If PG is connected, register there, otherwise register locally
    return (this.pgDb || this.mockDb).createUser(email, passwordHash, name);
  }

  async findUserByEmail(email: string): Promise<User | null> {
    // Look up in both or active
    let user = null;
    if (this.pgDb) {
      user = await this.pgDb.findUserByEmail(email);
    }
    if (!user) {
      user = await this.mockDb.findUserByEmail(email);
    }
    return user;
  }

  async findUserById(id: string): Promise<User | null> {
    const db = this.getActiveDbByItemId(id);
    return db.findUserById(id);
  }

  async updateUser(id: string, email: string, name: string): Promise<User> {
    const db = this.getActiveDbByItemId(id);
    return db.updateUser(id, email, name);
  }

  async resetUserPassword(id: string, passwordHash: string, requiresPasswordChange = false, expected?: PasswordVersion): Promise<boolean> {
    const db = this.getActiveDbByItemId(id);
    return db.resetUserPassword(id, passwordHash, requiresPasswordChange, expected);
  }

  // Ingredients
  async getIngredients(userId: string): Promise<Ingredient[]> {
    const db = this.getActiveDb(userId);
    return db.getIngredients(userId);
  }

  async addIngredient(userId: string, name: string, category: string, quantity: number, unit: string, expiryDate: string): Promise<Ingredient> {
    const db = this.getActiveDb(userId);
    return db.addIngredient(userId, name, category, quantity, unit, expiryDate);
  }

  async updateIngredient(userId: string, id: string, name: string, category: string, quantity: number, unit: string, expiryDate: string): Promise<Ingredient | undefined> {
    const db = this.getActiveDb(userId);
    return db.updateIngredient(userId, id, name, category, quantity, unit, expiryDate);
  }

  async deleteIngredient(userId: string, id: string, action?: string): Promise<boolean> {
    const db = this.getActiveDb(userId);
    return db.deleteIngredient(userId, id, action);
  }

  async getExpiredIngredients(userId: string): Promise<ExpiredIngredient[]> {
    const db = this.getActiveDb(userId);
    return db.getExpiredIngredients(userId);
  }

  async addExpiredIngredient(userId: string, name: string, category: string, quantity: number, unit: string, expiryDate: string): Promise<ExpiredIngredient> {
    const db = this.getActiveDb(userId);
    return db.addExpiredIngredient(userId, name, category, quantity, unit, expiryDate);
  }

  async deleteExpiredIngredient(userId: string, id: string): Promise<boolean> {
    const db = this.getActiveDb(userId);
    return db.deleteExpiredIngredient(userId, id);
  }

  async clearAllExpiredIngredients(userId: string): Promise<boolean> {
    const db = this.getActiveDb(userId);
    return db.clearAllExpiredIngredients(userId);
  }

  // Recipes
  async getRecipes(userId: string): Promise<Recipe[]> {
    return (this.pgDb || this.mockDb).getRecipes(userId);
  }

  async getDisabledRecipes(): Promise<Recipe[]> {
    return (this.pgDb || this.mockDb).getDisabledRecipes();
  }

  async toggleFavoriteRecipe(userId: string, recipeId: string): Promise<boolean> {
    const db = this.getActiveDb(userId);
    return db.toggleFavoriteRecipe(userId, recipeId);
  }

  async addCustomRecipe(
    userId: string,
    title: string,
    prepTime: string,
    difficulty: string,
    instructions: string[],
    ingredients: { name: string; amount: string }[],
    isGlobal: boolean = false,
    imageUrl?: string
  ): Promise<Recipe> {
    const db = this.getActiveDb(userId);
    return db.addCustomRecipe(userId, title, prepTime, difficulty, instructions, ingredients, isGlobal, imageUrl);
  }

  async updateCustomRecipe(
    recipeId: string,
    title: string,
    prepTime: string,
    difficulty: string,
    instructions: string[],
    ingredients: { name: string; amount: string }[],
    imageUrl?: string | null
  ): Promise<Recipe> {
    const db = this.getActiveDbByItemId(recipeId);
    return db.updateCustomRecipe(recipeId, title, prepTime, difficulty, instructions, ingredients, imageUrl);
  }

  async getAiUsageCount(userId: string): Promise<number> {
    const db = this.getActiveDb(userId);
    return db.getAiUsageCount(userId);
  }

  async getAiUsageCountByIpHash(ipHash: string): Promise<number> {
    // Check in the database active for user. If Postgres is connected, we check there. Otherwise mock.
    // However, IP limits block guest and registered users on the same backend, so checking Postgres if available is correct.
    return (this.pgDb || this.mockDb).getAiUsageCountByIpHash(ipHash);
  }

  async logAiUsage(userId: string, ipHash?: string): Promise<void> {
    const db = this.getActiveDb(userId);
    return db.logAiUsage(userId, ipHash);
  }

  async clearGuestData(): Promise<void> {
    await this.mockDb.clearGuestData();
  }

  async importGuestData(sourceId: string, userId: string): Promise<void> {
    const records = this.mockDb.guestRecords(sourceId);
    if (!records.ingredients.length && !records.recipes.length) return;
    const targetDb = this.getActiveDb(userId);
    if (targetDb instanceof PostgresDatabase) {
      await targetDb.receiveGuestRecords(userId, records);
      this.mockDb.finishGuestImport(records);
    } else {
      this.mockDb.finishGuestImport(records, userId);
    }
  }

  // Admin Controls
  async getAllUsers(): Promise<User[]> {
    return (this.pgDb || this.mockDb).getAllUsers();
  }

  async setUserBanStatus(userId: string, isBanned: boolean): Promise<boolean> {
    const db = this.getActiveDbByItemId(userId);
    return db.setUserBanStatus(userId, isBanned);
  }

  async deleteUser(userId: string): Promise<boolean> {
    const db = this.getActiveDbByItemId(userId);
    return db.deleteUser(userId);
  }

  async setRecipeActiveStatus(recipeId: string, isActive: boolean): Promise<boolean> {
    // Recipe lists are read from Postgres whenever it is configured, so status
    // changes must target that same database even when a recipe ID starts with "rec-".
    const db = this.pgDb || this.mockDb;
    return db.setRecipeActiveStatus(recipeId, isActive);
  }

  async deleteRecipe(recipeId: string): Promise<boolean> {
    const db = this.getActiveDbByItemId(recipeId);
    return db.deleteRecipe(recipeId);
  }

  async getAdminStats(): Promise<{ totalUsers: number; disabledRecipesCount: number; totalRecipes: number; bannedUsersCount: number }> {
    return (this.pgDb || this.mockDb).getAdminStats();
  }


  async addAuditLog(adminEmail: string, action: string, details: string, targetEmail?: string | null): Promise<boolean> {
    return (this.pgDb || this.mockDb).addAuditLog(adminEmail, action, details, targetEmail);
  }

  async getAuditLogs(): Promise<AuditLog[]> {
    return (this.pgDb || this.mockDb).getAuditLogs();
  }

  async getClassification(name: string): Promise<{ category: string; unit: string; expiryDays: number } | null> {
    return (this.pgDb || this.mockDb).getClassification(name);
  }

  async saveClassification(name: string, category: string, unit: string, expiryDays: number, source: string): Promise<void> {
    await (this.pgDb || this.mockDb).saveClassification(name, category, unit, expiryDays, source);
  }

  async getAllClassifications(): Promise<{ name: string; category: string; unit: string; expiryDays: number }[]> {
    return (this.pgDb || this.mockDb).getAllClassifications();
  }
}


// Global active database instance selection
let dbInstance: IDatabase;

export function getDatabase(): IDatabase {
  if (dbInstance) return dbInstance;
  dbInstance = new DualDatabase(process.env.DATABASE_URL);
  return dbInstance;
}
