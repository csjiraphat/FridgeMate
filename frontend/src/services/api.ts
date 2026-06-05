import Constants from 'expo-constants';

// Smart resolution for development server IP (helps Android emulator and real devices connect to server on localhost)
const getBaseUrl = (): string => {
  // If we are running in web browser, localhost is correct
  if (typeof window !== 'undefined' && window.location) {
    return 'http://localhost:5000/api';
  }

  // If mobile emulator/device, resolve host IP from debugger
  const debuggerHost = Constants.expoConfig?.hostUri;
  const ip = debuggerHost ? debuggerHost.split(':')[0] : '127.0.0.1';
  return `http://${ip}:5000/api`;
};

const BASE_URL = getBaseUrl();
console.log(`[API] Resolved backend URL: ${BASE_URL}`);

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
  is_favorite: boolean;
  ingredients: { name: string; amount: string }[];
  matchPercentage: number;
  matchedIngredients: string[];
  missingIngredients: string[];
}

export const api = {
  // Ingredients Endpoints
  async getIngredients(): Promise<Ingredient[]> {
    const res = await fetch(`${BASE_URL}/ingredients`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async addIngredient(data: { name: string; category: string; quantity: number; unit: string; expiryDate: string }): Promise<Ingredient> {
    const res = await fetch(`${BASE_URL}/ingredients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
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
    const res = await fetch(`${BASE_URL}/ingredients/scan?code=${code}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  // Recipes Endpoints
  async getRecipes(): Promise<Recipe[]> {
    const res = await fetch(`${BASE_URL}/recipes`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  async toggleFavorite(recipeId: string): Promise<boolean> {
    const res = await fetch(`${BASE_URL}/recipes/favorite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipeId })
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.isFavorite;
  },

  async addCustomRecipe(data: {
    title: string;
    prepTime: string;
    difficulty: string;
    instructions: string[];
    ingredients: { name: string; amount: string }[];
  }): Promise<Recipe> {
    const res = await fetch(`${BASE_URL}/recipes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  },

  // Health/Status check (for live backend sync detecting server restarts)
  async getStatus(): Promise<{ status: string; startTime: number }> {
    const res = await fetch(`${BASE_URL.replace('/api', '')}/api/status`);
    return await res.json();
  }
};
