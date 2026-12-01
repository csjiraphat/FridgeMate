import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, Ingredient, Recipe, User, AuditLog, ExpiredIngredient } from '../services/api';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface FridgeContextType {
  ingredients: Ingredient[];
  recipes: Recipe[];
  user: User | null;
  isLoading: boolean;
  error: string | null;
  sharedDictionary: Record<string, { category: string; unit: string; expiryDays: number }>;
  isOffline: boolean;
  refreshData: (overrideUser?: User | null) => Promise<void>;
  addIngredient: (data: { name: string; category: string; quantity: number; unit: string; expiryDate: string }) => Promise<void>;
  updateIngredient: (id: string, data: { name: string; category: string; quantity: number; unit: string; expiryDate: string }) => Promise<void>;
  deleteIngredient: (id: string) => Promise<void>;
  deleteIngredientWithAction: (id: string, action: 'consume' | 'expired') => Promise<void>;
  expiredIngredients: ExpiredIngredient[];
  deleteExpiredIngredient: (id: string) => Promise<void>;
  clearAllExpiredIngredients: () => Promise<void>;
  toggleFavorite: (recipeId: string) => Promise<void>;
  addCustomRecipe: (data: {
    title: string;
    prepTime: string;
    difficulty: string;
    instructions: string[];
    ingredients: { name: string; amount: string }[];
    imageUri?: string;
  }) => Promise<void>;
  updateCustomRecipe: (recipeId: string, data: {
    title: string;
    prepTime: string;
    difficulty: string;
    instructions: string[];
    ingredients: { name: string; amount: string }[];
    imageUri?: string;
    deleteImage?: boolean;
  }) => Promise<void>;
  qrLookup: (code: string) => Promise<{ name: string; category: string; quantity: number; unit: string; expiryDate: string }>;
  
  // Auth Functions
  loginUser: (email: string, password?: string) => Promise<void>;
  registerUser: (email: string, password: string, name: string) => Promise<void>;
  logoutUser: () => void;
  updateProfileUser: (email: string, name: string) => Promise<void>;
  forgotPasswordUser: (email: string) => Promise<{ message: string; tempPasswordHint?: string }>;
  changePasswordUser: (currentPassword: string, newPassword: string) => Promise<void>;

  // Admin Properties & Controls
  adminUsers: User[];
  adminStats: { totalUsers: number; disabledRecipesCount: number; totalRecipes: number; bannedUsersCount: number } | null;
  adminAuditLogs: AuditLog[];
  loadAdminData: () => Promise<void>;
  banUser: (targetUserId: string, isBanned: boolean) => Promise<void>;
  deleteUser: (targetUserId: string) => Promise<void>;
  toggleRecipeActive: (recipeId: string, isActive: boolean) => Promise<void>;
  deleteRecipe: (recipeId: string) => Promise<void>;
}


const FridgeContext = createContext<FridgeContextType | undefined>(undefined);

export const FridgeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [user, setUser] = useState<User | null>(null); // null = Guest Mode
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [backendStartTime, setBackendStartTime] = useState<number | null>(null);

  // Offline and Synced Dictionary States
  const [sharedDictionary, setSharedDictionary] = useState<Record<string, { category: string; unit: string; expiryDays: number }>>({});
  const [expiredIngredients, setExpiredIngredients] = useState<ExpiredIngredient[]>([]);
  const [isOffline, setIsOffline] = useState<boolean>(false);

  // Admin States
  const [adminUsers, setAdminUsers] = useState<User[]>([]);
  const [adminStats, setAdminStats] = useState<{ totalUsers: number; disabledRecipesCount: number; totalRecipes: number; bannedUsersCount: number } | null>(null);
  const [adminAuditLogs, setAdminAuditLogs] = useState<AuditLog[]>([]);

  // Load cached data from AsyncStorage on startup
  useEffect(() => {
    const loadCachedData = async () => {
      try {
        const cachedUser = await AsyncStorage.getItem('cached_user');
        let parsedUser: User | null = null;
        if (cachedUser) {
          parsedUser = JSON.parse(cachedUser);
          setUser(parsedUser);
        }

        const activeUserId = parsedUser ? parsedUser.id : 'guest';

        const [cachedIngs, cachedRecs, cachedDict, cachedExpired] = await Promise.all([
          AsyncStorage.getItem(`cached_ingredients_${activeUserId}`),
          AsyncStorage.getItem(`cached_recipes_${activeUserId}`),
          AsyncStorage.getItem('cached_shared_dictionary'),
          AsyncStorage.getItem(`cached_expired_${activeUserId}`)
        ]);

        if (cachedIngs) {
          setIngredients(JSON.parse(cachedIngs));
        }
        if (cachedRecs) {
          setRecipes(JSON.parse(cachedRecs));
        }
        if (cachedDict) {
          setSharedDictionary(JSON.parse(cachedDict));
        }
        if (cachedExpired) {
          setExpiredIngredients(JSON.parse(cachedExpired));
        }
      } catch (err) {
        console.warn('[Store] Failed to load cached data:', err);
      } finally {
        setIsLoading(false);
      }
    };

    loadCachedData();
  }, []);

  // Load all ingredients and recipes using the active userId ('guest' or authenticated UUID)
  const refreshData = useCallback(async (overrideUser?: User | null) => {
    // Only show spinner on first boot with no cache
    if (ingredients.length === 0 && recipes.length === 0) {
      setIsLoading(true);
    }
    setError(null);
    const currentUser = overrideUser !== undefined ? overrideUser : user;
    const activeUserId = currentUser ? currentUser.id : 'guest';
    try {
      const [ings, recs, dict, status, expired] = await Promise.all([
        api.getIngredients(activeUserId),
        api.getRecipes(activeUserId),
        api.getSharedDictionary().catch(() => ({})),
        api.getStatus().catch(() => null),
        api.getExpiredIngredients(activeUserId).catch(() => [] as ExpiredIngredient[])
      ]);
      setIngredients(ings);
      setRecipes(recs);
      setSharedDictionary(dict);
      setExpiredIngredients(expired);
      setIsOffline(false);
      if (status) {
        setBackendStartTime(status.startTime);
      }

      // Save to cache asynchronously
      await Promise.all([
        AsyncStorage.setItem(`cached_ingredients_${activeUserId}`, JSON.stringify(ings)),
        AsyncStorage.setItem(`cached_recipes_${activeUserId}`, JSON.stringify(recs)),
        AsyncStorage.setItem('cached_shared_dictionary', JSON.stringify(dict)),
        AsyncStorage.setItem(`cached_expired_${activeUserId}`, JSON.stringify(expired))
      ]);
    } catch (err: any) {
      console.warn('[Store] Error loading data from backend API, using local cache:', err.message);
      setIsOffline(true);
      setError('โหมดออฟไลน์: ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์หลังบ้านได้');
    } finally {
      setIsLoading(false);
    }
  }, [user, ingredients.length, recipes.length]);

  // Poll server status to detect backend nodemon restarts
  useEffect(() => {
    refreshData();

    const interval = setInterval(async () => {
      try {
        const status = await api.getStatus();
        if (backendStartTime !== null && status.startTime !== backendStartTime) {
          console.log('[Sync] Backend restarted (Nodemon change). Refreshing state...');
          setBackendStartTime(status.startTime);
          refreshData();
        }
      } catch (e) {
        // Silent catch for polling failures
      }
    }, 4000); // Check every 4 seconds

    return () => clearInterval(interval);
  }, [backendStartTime, refreshData]);

  // Auth operations
  const loginUser = async (email: string, password?: string) => {
    try {
      setError(null);
      const loggedUser = await api.login({ email, password });

      // Gather guest items for sync
      const guestIngs = ingredients.filter(i => i.user_id === 'guest' || !i.user_id);
      const guestRecs = recipes.filter(r => !r.is_global && (r.created_by === 'guest' || !r.created_by));

      if (guestIngs.length > 0 || guestRecs.length > 0) {
        try {
          await api.syncData(loggedUser.id, {
            ingredients: guestIngs.map(i => ({
              name: i.name,
              category: i.category,
              quantity: i.quantity,
              unit: i.unit,
              expiryDate: i.expiry_date.split('T')[0]
            })),
            recipes: guestRecs.map(r => ({
              title: r.title,
              prepTime: r.prep_time,
              difficulty: r.difficulty,
              instructions: r.instructions,
              ingredients: r.ingredients || []
            }))
          });

          await Promise.all([
            AsyncStorage.removeItem('cached_ingredients_guest'),
            AsyncStorage.removeItem('cached_recipes_guest'),
            AsyncStorage.removeItem('cached_expired_guest')
          ]);
        } catch (syncErr) {
          console.warn('[Sync] Failed to sync guest data:', syncErr);
        }
      }

      setUser(loggedUser);
      await AsyncStorage.setItem('cached_user', JSON.stringify(loggedUser));
      await refreshData(loggedUser);
    } catch (err: any) {
      setError(err.message || 'อีเมลหรือรหัสผ่านไม่ถูกต้อง');
      throw err;
    }
  };

  const registerUser = async (email: string, password: string, name: string) => {
    try {
      setError(null);
      const registeredUser = await api.register({ email, password, name });

      // Gather guest items for sync
      const guestIngs = ingredients.filter(i => i.user_id === 'guest' || !i.user_id);
      const guestRecs = recipes.filter(r => !r.is_global && (r.created_by === 'guest' || !r.created_by));

      if (guestIngs.length > 0 || guestRecs.length > 0) {
        try {
          await api.syncData(registeredUser.id, {
            ingredients: guestIngs.map(i => ({
              name: i.name,
              category: i.category,
              quantity: i.quantity,
              unit: i.unit,
              expiryDate: i.expiry_date.split('T')[0]
            })),
            recipes: guestRecs.map(r => ({
              title: r.title,
              prepTime: r.prep_time,
              difficulty: r.difficulty,
              instructions: r.instructions,
              ingredients: r.ingredients || []
            }))
          });

          await Promise.all([
            AsyncStorage.removeItem('cached_ingredients_guest'),
            AsyncStorage.removeItem('cached_recipes_guest'),
            AsyncStorage.removeItem('cached_expired_guest')
          ]);
        } catch (syncErr) {
          console.warn('[Sync] Failed to sync guest data:', syncErr);
        }
      }

      setUser(registeredUser);
      await AsyncStorage.setItem('cached_user', JSON.stringify(registeredUser));
      await refreshData(registeredUser);
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถสมัครสมาชิกได้');
      throw err;
    }
  };

  const logoutUser = () => {
    setUser(null);
    AsyncStorage.removeItem('cached_user').catch(() => null);
    refreshData(null);
  };

  const updateProfileUser = async (email: string, name: string) => {
    if (!user) return;
    try {
      setError(null);
      const updatedUser = await api.updateProfile({ id: user.id, email, name });
      setUser(updatedUser);
      await AsyncStorage.setItem('cached_user', JSON.stringify(updatedUser));
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถแก้ไขโปรไฟล์ได้');
      throw err;
    }
  };

  const forgotPasswordUser = async (email: string) => {
    try {
      setError(null);
      return await api.forgotPassword(email);
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถกู้คืนรหัสผ่านได้');
      throw err;
    }
  };

  const changePasswordUser = async (currentPassword: string, newPassword: string) => {
    if (!user) return;
    try {
      setError(null);
      await api.changePassword({ userId: user.id, currentPassword, newPassword });
      const updatedUser = { ...user, requires_password_change: false };
      setUser(updatedUser);
      await AsyncStorage.setItem('cached_user', JSON.stringify(updatedUser));
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถเปลี่ยนรหัสผ่านได้');
      throw err;
    }
  };

  // Add ingredient
  const addIngredient = async (data: { name: string; category: string; quantity: number; unit: string; expiryDate: string }) => {
    const activeUserId = user ? user.id : 'guest';
    try {
      await api.addIngredient(activeUserId, data);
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

  const deleteIngredientWithAction = async (id: string, action: 'consume' | 'expired') => {
    try {
      await api.deleteIngredientWithAction(id, action);
      await refreshData();
    } catch (err: any) {
      setError('ไม่สามารถลบวัตถุดิบได้');
      throw err;
    }
  };

  const deleteExpiredIngredient = async (id: string) => {
    try {
      await api.deleteExpiredIngredient(id);
      await refreshData();
    } catch (err: any) {
      setError('ไม่สามารถลบรายการประวัติได้');
      throw err;
    }
  };

  const clearAllExpiredIngredients = async () => {
    const activeUserId = user ? user.id : 'guest';
    try {
      await api.clearAllExpiredIngredients(activeUserId);
      await refreshData();
    } catch (err: any) {
      setError('ไม่สามารถล้างประวัติได้');
      throw err;
    }
  };

  // Toggle recipe favorite
  const toggleFavorite = async (recipeId: string) => {
    const activeUserId = user ? user.id : 'guest';
    try {
      const isFav = await api.toggleFavorite(activeUserId, recipeId);
      setRecipes((prev) =>
        prev.map((r) => (r.id === recipeId ? { ...r, is_favorite: isFav } : r))
      );
      const recs = await api.getRecipes(activeUserId);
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
    imageUri?: string;
  }) => {
    const activeUserId = user ? user.id : 'guest';
    try {
      await api.addCustomRecipe(activeUserId, data);
      await refreshData();
    } catch (err: any) {
      setError('ไม่สามารถเพิ่มสูตรอาหารได้');
      throw err;
    }
  };

  const updateCustomRecipe = async (recipeId: string, data: {
    title: string;
    prepTime: string;
    difficulty: string;
    instructions: string[];
    ingredients: { name: string; amount: string }[];
    imageUri?: string;
    deleteImage?: boolean;
  }) => {
    const activeUserId = user ? user.id : 'guest';
    try {
      await api.updateCustomRecipe(recipeId, activeUserId, data);
      await refreshData();
    } catch (err: any) {
      setError('ไม่สามารถแก้ไขสูตรอาหารได้');
      throw err;
    }
  };

  // QR Scan Lookup
  const qrLookup = async (code: string) => {
    return await api.lookupQR(code);
  };

  // Admin Operations
  const loadAdminData = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    try {
      const [usersList, stats, logs] = await Promise.all([
        api.adminGetUsers(user.id),
        api.adminGetStats(user.id),
        api.adminGetAuditLogs(user.id).catch(() => [] as AuditLog[])
      ]);
      setAdminUsers(usersList);
      setAdminStats(stats);
      setAdminAuditLogs(logs);
    } catch (err) {
      console.error('[Store] Error loading admin data:', err);
    }
  }, [user]);


  const banUser = async (targetUserId: string, isBanned: boolean) => {
    if (!user || user.role !== 'admin') return;
    try {
      await api.adminToggleBanUser(user.id, targetUserId, isBanned);
      await loadAdminData();
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถอัปเดตสถานะการแบนได้');
      throw err;
    }
  };

  const deleteUser = async (targetUserId: string) => {
    if (!user || user.role !== 'admin') return;
    try {
      await api.adminDeleteUser(user.id, targetUserId);
      await loadAdminData();
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถลบผู้ใช้งานได้');
      throw err;
    }
  };

  const toggleRecipeActive = async (recipeId: string, isActive: boolean) => {
    if (!user || user.role !== 'admin') return;
    try {
      await api.adminToggleRecipe(user.id, recipeId, isActive);
      await refreshData();
      await loadAdminData();
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถเปลี่ยนสถานะสูตรอาหารได้');
      throw err;
    }
  };

  const deleteRecipe = async (recipeId: string) => {
    if (!user) return;
    try {
      await api.deleteRecipe(user.id, recipeId);
      await refreshData();
      if (user.role === 'admin') {
        await loadAdminData();
      }
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถลบสูตรอาหารได้');
      throw err;
    }
  };


  // Auto load admin data if logged in as admin
  useEffect(() => {
    if (user && user.role === 'admin') {
      loadAdminData();
    } else {
      setAdminUsers([]);
      setAdminStats(null);
      setAdminAuditLogs([]);
    }
  }, [user, loadAdminData]);


  return (
    <FridgeContext.Provider
      value={{
        ingredients,
        recipes,
        user,
        isLoading,
        error,
        sharedDictionary,
        isOffline,
        refreshData,
        addIngredient,
        updateIngredient,
        deleteIngredient,
        deleteIngredientWithAction,
        expiredIngredients,
        deleteExpiredIngredient,
        clearAllExpiredIngredients,
        toggleFavorite,
        addCustomRecipe,
        updateCustomRecipe,
        qrLookup,
        loginUser,
        registerUser,
        logoutUser,
        updateProfileUser,
        forgotPasswordUser,
        changePasswordUser,
        adminUsers,
        adminStats,
        adminAuditLogs,
        loadAdminData,
        banUser,
        deleteUser,
        toggleRecipeActive,
        deleteRecipe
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
