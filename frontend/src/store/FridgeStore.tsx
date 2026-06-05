import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, Ingredient, Recipe } from '../services/api';

interface FridgeContextType {
  ingredients: Ingredient[];
  recipes: Recipe[];
  isLoading: boolean;
  error: string | null;
  refreshData: () => Promise<void>;
  addIngredient: (data: { name: string; category: string; quantity: number; unit: string; expiryDate: string }) => Promise<void>;
  updateIngredient: (id: string, data: { name: string; category: string; quantity: number; unit: string; expiryDate: string }) => Promise<void>;
  deleteIngredient: (id: string) => Promise<void>;
  toggleFavorite: (recipeId: string) => Promise<void>;
  addCustomRecipe: (data: {
    title: string;
    prepTime: string;
    difficulty: string;
    instructions: string[];
    ingredients: { name: string; amount: string }[];
  }) => Promise<void>;
  qrLookup: (code: string) => Promise<{ name: string; category: string; quantity: number; unit: string; expiryDate: string }>;
}

const FridgeContext = createContext<FridgeContextType | undefined>(undefined);

export const FridgeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [backendStartTime, setBackendStartTime] = useState<number | null>(null);

  // Load all ingredients and recipes
  const refreshData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [ings, recs, status] = await Promise.all([
        api.getIngredients(),
        api.getRecipes(),
        api.getStatus().catch(() => null)
      ]);
      setIngredients(ings);
      setRecipes(recs);
      if (status) {
        setBackendStartTime(status.startTime);
      }
    } catch (err: any) {
      console.warn('[Store] Error loading data from backend API:', err.message);
      setError('ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์หลังบ้านได้');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Poll server status to detect backend nodemon restarts
  useEffect(() => {
    refreshData();

    const interval = setInterval(async () => {
      try {
        const status = await api.getStatus();
        if (backendStartTime !== null && status.startTime !== backendStartTime) {
          console.log('[Sync] Backend restarted (Nodemon change). Refreshing state...');
          setBackendStartTime(status.startTime);
          // Silent refresh
          const [ings, recs] = await Promise.all([
            api.getIngredients(),
            api.getRecipes()
          ]);
          setIngredients(ings);
          setRecipes(recs);
        }
      } catch (e) {
        // Silent catch for polling failures
      }
    }, 4000); // Check every 4 seconds

    return () => clearInterval(interval);
  }, [backendStartTime, refreshData]);

  // Add ingredient
  const addIngredient = async (data: { name: string; category: string; quantity: number; unit: string; expiryDate: string }) => {
    try {
      await api.addIngredient(data);
      await refreshData();
    } catch (err: any) {
      setError('ไม่สามารถเพิ่มวัตถุดิบได้');
      throw err;
    }
  };

  // Update ingredient
  const updateIngredient = async (id: string, data: { name: string; category: string; quantity: number; unit: string; expiryDate: string }) => {
    try {
      await api.updateIngredient(id, data);
      await refreshData();
    } catch (err: any) {
      setError('ไม่สามารถแก้ไขวัตถุดิบได้');
      throw err;
    }
  };

  // Delete ingredient
  const deleteIngredient = async (id: string) => {
    try {
      await api.deleteIngredient(id);
      await refreshData();
    } catch (err: any) {
      setError('ไม่สามารถลบวัตถุดิบได้');
      throw err;
    }
  };

  // Toggle recipe favorite
  const toggleFavorite = async (recipeId: string) => {
    try {
      const isFav = await api.toggleFavorite(recipeId);
      // Optimistically update
      setRecipes((prev) =>
        prev.map((r) => (r.id === recipeId ? { ...r, is_favorite: isFav } : r))
      );
      // Background load
      const recs = await api.getRecipes();
      setRecipes(recs);
    } catch (err: any) {
      setError('ไม่สามารถบันทึกเมนูโปรดได้');
      throw err;
    }
  };

  // Add custom recipe
  const addCustomRecipe = async (data: {
    title: string;
    prepTime: string;
    difficulty: string;
    instructions: string[];
    ingredients: { name: string; amount: string }[];
  }) => {
    try {
      await api.addCustomRecipe(data);
      await refreshData();
    } catch (err: any) {
      setError('ไม่สามารถเพิ่มสูตรอาหารได้');
      throw err;
    }
  };

  // QR Scan Lookup
  const qrLookup = async (code: string) => {
    return await api.lookupQR(code);
  };

  return (
    <FridgeContext.Provider
      value={{
        ingredients,
        recipes,
        isLoading,
        error,
        refreshData,
        addIngredient,
        updateIngredient,
        deleteIngredient,
        toggleFavorite,
        addCustomRecipe,
        qrLookup
      }}
    >
      {children}
    </FridgeContext.Provider>
  );
};

export const useFridge = () => {
  const context = useContext(FridgeContext);
  if (context === undefined) {
    throw new Error('useFridge must be used within a FridgeProvider');
  }
  return context;
};
