import Constants from 'expo-constants';
import { Platform } from 'react-native';

const getBaseUrl = (): string => {
  if (typeof window !== 'undefined' && window.location && Platform.OS === 'web') {
    return 'http://localhost:5000/api';
  }

  const debuggerHost = Constants.expoConfig?.hostUri;
  if (debuggerHost) {
    const ip = debuggerHost.split(':')[0];
    return `http://${ip}:5000/api`;
  }

  const ip = Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
  return `http://${ip}:5000/api`;
};

const BASE_URL = getBaseUrl();
console.log(`[API] Resolved backend URL: ${BASE_URL}`);

export interface User {
  id: string;
  email: string;
  name: string;
  role: string; // 'user' หรือ 'admin'
  is_banned: boolean;
  requires_password_change?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Ingredient {
  id: string;
  user_id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  expiry_date: string;
  days_left: number;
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
  is_active: boolean; // สถานะการเปิด/ปิดสูตรอาหาร
  is_favorite: boolean;
  ingredients: { name: string; amount: string }[];
  matchPercentage: number;
  matchedIngredients: string[];
  missingIngredients: string[];
  created_at?: string;
  updated_at?: string;
}

export type AuditCategory = 'ADMIN_ACTIVITY' | 'SECURITY' | 'USAGE' | 'USER_ACTIVITY';

export interface AuditLog {
  id: string;
  admin_email: string;
  actor_email?: string;
  target_email?: string | null;
  category?: AuditCategory;
  severity?: 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';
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

export const api = {
  // Authentication Endpoints
  async register(data: { email: string; password?: string; name: string }): Promise<User> {
    const res = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async login(data: { email: string; password?: string }): Promise<User> {
    const res = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async updateProfile(data: { id: string; email: string; name: string }): Promise<User> {
    const res = await fetch(`${BASE_URL}/auth/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async forgotPassword(email: string): Promise<{ message: string; tempPasswordHint?: string }> {
    const res = await fetch(`${BASE_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json;
  },

  async changePassword(data: { userId: string; currentPassword?: string; newPassword?: string }): Promise<void> {
    const res = await fetch(`${BASE_URL}/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
  },

  async syncData(userId: string, data: {
    ingredients: { name: string; category: string; quantity: number; unit: string; expiryDate: string }[];
    recipes: { title: string; prepTime: string; difficulty: string; instructions: string[]; ingredients: { name: string; amount: string }[] }[];
  }): Promise<void> {
    const res = await fetch(`${BASE_URL}/auth/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, ...data })
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
  },

  // Ingredients Endpoints
  async getIngredients(userId: string): Promise<Ingredient[]> {
    const res = await fetch(`${BASE_URL}/ingredients?userId=${userId}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async addIngredient(userId: string, data: { name: string; category: string; quantity: number; unit: string; expiryDate: string }): Promise<Ingredient> {
    const res = await fetch(`${BASE_URL}/ingredients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, ...data })
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async updateIngredient(id: string, data: { name: string; category: string; quantity: number; unit: string; expiryDate: string }): Promise<Ingredient> {
    const res = await fetch(`${BASE_URL}/ingredients/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async deleteIngredient(id: string): Promise<boolean> {
    const res = await fetch(`${BASE_URL}/ingredients/${id}`, {
      method: 'DELETE'
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return true;
  },

  async lookupQR(code: string): Promise<{ name: string; category: string; quantity: number; unit: string; expiryDate: string }> {
    const res = await fetch(`${BASE_URL}/ingredients/scan?code=${encodeURIComponent(code)}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async lookupBarcodeWithGemini(barcode: string): Promise<{ name: string; category: string; quantity: number; unit: string; expiryDate: string }> {
    const res = await fetch(`${BASE_URL}/ingredients/lookup-barcode?barcode=${encodeURIComponent(barcode)}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async scanImageForQR(imageUri: string, imageFile?: File): Promise<string> {
    // XMLHttpRequest is required for reliable multipart/form-data uploads in React Native.
    // fetch() with FormData hits "Unsupported FormDataPart implementation" on Hermes/JSC.
    const webFile = Platform.OS === 'web'
      ? imageFile ?? await (await fetch(imageUri)).blob()
      : undefined;
    return new Promise((resolve, reject) => {
      const uriParts = imageUri.split('/');
      const fileName = uriParts[uriParts.length - 1] || 'scan.jpg';
      const ext = fileName.split('.').pop()?.toLowerCase();
      const mimeType = ext === 'png' ? 'image/png' : 'image/jpeg';

      const formData = new FormData();
      if (webFile) {
        formData.append('image', webFile, imageFile?.name || fileName);
      } else {
        formData.append('image', { uri: imageUri, type: mimeType, name: fileName } as any);
      }

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${BASE_URL}/ingredients/scan-image`);
      xhr.setRequestHeader('Accept', 'application/json');

      xhr.onload = () => {
        try {
          const json = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300 && json.success && typeof json.data === 'string' && json.data.trim()) {
            resolve(json.data.trim());
          } else {
            reject(new Error(json.error || 'สแกนไม่สำเร็จ'));
          }
        } catch {
          reject(new Error('ไม่สามารถแปลงข้อมูลจาก server ได้'));
        }
      };

      xhr.onerror = () => reject(new Error('ไม่สามารถเชื่อมต่อกับ server ได้'));
      xhr.ontimeout = () => reject(new Error('หมดเวลาการเชื่อมต่อ'));
      xhr.timeout = 30000;
      xhr.send(formData);
    });
  },

  async classifyIngredient(name: string): Promise<{ category: string; unit: string; expiryDays: number; source: string }> {
    const res = await fetch(`${BASE_URL}/ingredients/classify?name=${encodeURIComponent(name)}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return {
      ...json.data,
      source: json.source
    };
  },

  async getSharedDictionary(): Promise<Record<string, { category: string; unit: string; expiryDays: number }>> {
    const res = await fetch(`${BASE_URL}/ingredients/classify/all`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    const dict: Record<string, { category: string; unit: string; expiryDays: number }> = {};
    if (Array.isArray(json.data)) {
      json.data.forEach((item: any) => {
        if (item.name) {
          dict[item.name.toLowerCase()] = {
            category: item.category,
            unit: item.unit,
            expiryDays: item.expiryDays
          };
        }
      });
    }
    return dict;
  },

  // Recipes Endpoints
  async getRecipes(userId: string): Promise<Recipe[]> {
    const res = await fetch(`${BASE_URL}/recipes?userId=${userId}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async toggleFavorite(userId: string, recipeId: string): Promise<boolean> {
    const res = await fetch(`${BASE_URL}/recipes/favorite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, recipeId })
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.isFavorite;
  },

  async addCustomRecipe(userId: string, data: {
    title: string;
    prepTime: string;
    difficulty: string;
    instructions: string[];
    ingredients: { name: string; amount: string }[];
    imageUri?: string;
  }): Promise<Recipe> {
    if (!data.imageUri) {
      const res = await fetch(`${BASE_URL}/recipes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, ...data })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      return json.data;
    }

    return new Promise((resolve, reject) => {
      const uriParts = data.imageUri!.split('/');
      const fileName = uriParts[uriParts.length - 1] || 'recipe.jpg';
      const ext = fileName.split('.').pop()?.toLowerCase();
      const mimeType = ext === 'png' ? 'image/png' : 'image/jpeg';

      const formData = new FormData();
      formData.append('userId', userId);
      formData.append('title', data.title);
      formData.append('prepTime', data.prepTime);
      formData.append('difficulty', data.difficulty);
      formData.append('instructions', JSON.stringify(data.instructions));
      formData.append('ingredients', JSON.stringify(data.ingredients));
      
      formData.append('image', {
        uri: data.imageUri,
        type: mimeType,
        name: fileName,
      } as any);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${BASE_URL}/recipes`);
      xhr.setRequestHeader('Accept', 'application/json');

      xhr.onload = () => {
        try {
          const json = JSON.parse(xhr.responseText);
          if (json.success) {
            resolve(json.data);
          } else {
            reject(new Error(json.error || 'ไม่สามารถบันทึกสูตรอาหารได้'));
          }
        } catch {
          reject(new Error('ไม่สามารถแปลงข้อมูลจาก server ได้'));
        }
      };

      xhr.onerror = () => reject(new Error('ไม่สามารถเชื่อมต่อกับ server ได้'));
      xhr.ontimeout = () => reject(new Error('หมดเวลาการเชื่อมต่อ'));
      xhr.timeout = 30000;
      xhr.send(formData);
    });
  },

  async updateCustomRecipe(recipeId: string, userId: string, data: {
    title: string;
    prepTime: string;
    difficulty: string;
    instructions: string[];
    ingredients: { name: string; amount: string }[];
    imageUri?: string;
    deleteImage?: boolean;
  }): Promise<Recipe> {
    if (!data.imageUri) {
      const res = await fetch(`${BASE_URL}/recipes/${recipeId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, ...data })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      return json.data;
    }

    return new Promise((resolve, reject) => {
      const uriParts = data.imageUri!.split('/');
      const fileName = uriParts[uriParts.length - 1] || 'recipe.jpg';
      const ext = fileName.split('.').pop()?.toLowerCase();
      const mimeType = ext === 'png' ? 'image/png' : 'image/jpeg';

      const formData = new FormData();
      formData.append('userId', userId);
      formData.append('title', data.title);
      formData.append('prepTime', data.prepTime);
      formData.append('difficulty', data.difficulty);
      formData.append('instructions', JSON.stringify(data.instructions));
      formData.append('ingredients', JSON.stringify(data.ingredients));
      if (data.deleteImage) {
        formData.append('deleteImage', 'true');
      }
      
      formData.append('image', {
        uri: data.imageUri,
        type: mimeType,
        name: fileName,
      } as any);

      const xhr = new XMLHttpRequest();
      xhr.open('PUT', `${BASE_URL}/recipes/${recipeId}`);
      xhr.setRequestHeader('Accept', 'application/json');

      xhr.onload = () => {
        try {
          const json = JSON.parse(xhr.responseText);
          if (json.success) {
            resolve(json.data);
          } else {
            reject(new Error(json.error || 'ไม่สามารถแก้ไขสูตรอาหารได้'));
          }
        } catch {
          reject(new Error('ไม่สามารถแปลงข้อมูลจาก server ได้'));
        }
      };

      xhr.onerror = () => reject(new Error('ไม่สามารถเชื่อมต่อกับ server ได้'));
      xhr.ontimeout = () => reject(new Error('หมดเวลาการเชื่อมต่อ'));
      xhr.timeout = 30000;
      xhr.send(formData);
    });
  },

  async deleteRecipe(userId: string, recipeId: string): Promise<boolean> {
    const res = await fetch(`${BASE_URL}/recipes/${recipeId}?userId=${userId}`, {
      method: 'DELETE'
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return true;
  },

  // Health/Status check (for live backend sync detecting server restarts)
  async getStatus(): Promise<{ status: string; startTime: number }> {
    const res = await fetch(`${BASE_URL.replace('/api', '')}/api/status`);
    return await res.json();
  },

  // Admin Controls API
  async adminGetUsers(adminId: string): Promise<User[]> {
    const res = await fetch(`${BASE_URL}/auth/admin/users?adminId=${adminId}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async adminToggleBanUser(adminId: string, targetUserId: string, isBanned: boolean): Promise<boolean> {
    const res = await fetch(`${BASE_URL}/auth/admin/users/${targetUserId}/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminId, isBanned })
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return true;
  },

  async adminDeleteUser(adminId: string, targetUserId: string): Promise<boolean> {
    const res = await fetch(`${BASE_URL}/auth/admin/users/${targetUserId}?adminId=${adminId}`, {
      method: 'DELETE'
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return true;
  },

  async adminToggleRecipe(adminId: string, recipeId: string, isActive: boolean): Promise<boolean> {
    const res = await fetch(`${BASE_URL}/recipes/admin/${recipeId}/toggle`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminId, isActive })
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return true;
  },

  async adminGetDisabledRecipes(adminId: string): Promise<Recipe[]> {
    const res = await fetch(`${BASE_URL}/recipes/admin/disabled?adminId=${encodeURIComponent(adminId)}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async adminDeleteRecipe(adminId: string, recipeId: string): Promise<boolean> {
    const res = await fetch(`${BASE_URL}/recipes/admin/${recipeId}?adminId=${adminId}`, {
      method: 'DELETE'
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return true;
  },

  async adminGetStats(adminId: string): Promise<{ totalUsers: number; disabledRecipesCount: number; totalRecipes: number; bannedUsersCount: number }> {
    const res = await fetch(`${BASE_URL}/auth/admin/stats?adminId=${adminId}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async adminGetAuditLogs(adminId: string): Promise<AuditLog[]> {
    const res = await fetch(`${BASE_URL}/auth/admin/audit-logs?adminId=${adminId}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  // Expired History Endpoints
  async getExpiredIngredients(userId: string): Promise<ExpiredIngredient[]> {
    const res = await fetch(`${BASE_URL}/ingredients/expired?userId=${userId}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async clearAllExpiredIngredients(userId: string): Promise<boolean> {
    const res = await fetch(`${BASE_URL}/ingredients/expired/all?userId=${userId}`, {
      method: 'DELETE'
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return true;
  },

  async deleteExpiredIngredient(id: string): Promise<boolean> {
    const res = await fetch(`${BASE_URL}/ingredients/expired/${id}`, {
      method: 'DELETE'
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return true;
  },

  async deleteIngredientWithAction(id: string, action: 'consume' | 'expired'): Promise<boolean> {
    const res = await fetch(`${BASE_URL}/ingredients/${id}?action=${action}`, {
      method: 'DELETE'
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return true;
  },

  // Recommended Quick Recipes
  async getQuickRecommendRecipes(userId: string): Promise<Recipe[]> {
    const res = await fetch(`${BASE_URL}/recipes/quick-recommend?userId=${userId}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async generateAIQuickRecipe(userId: string, ingredientNames: string[]): Promise<Recipe> {
    const res = await fetch(`${BASE_URL}/recipes/ai-quick-recommend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, ingredientNames })
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  }
};

