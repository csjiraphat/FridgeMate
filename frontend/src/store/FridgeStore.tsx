import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { api, Ingredient, Recipe, User, AuditLog, ExpiredIngredient } from '../services/api';
import { SessionExpired } from '../services/sessionTransport';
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
  qrLookup: (code: string) => ReturnType<typeof api.lookupQR>;
  
  // Auth Functions
  loginUser: (email: string, password?: string) => Promise<void>;
  registerUser: (email: string, password: string, name: string) => Promise<void>;
  logoutUser: () => Promise<void>;
  updateProfileUser: (email: string, name: string) => Promise<void>;
  forgotPasswordUser: (email: string) => Promise<{ message: string }>;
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
const GUEST_CACHE_ID = 'guest-v2';

export const FridgeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [user, setUser] = useState<User | null>(null); // null = Guest Mode
  const [ready, setReady] = useState(false);
  const refreshVersion = useRef(0);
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
        const parsedUser = await api.restoreSession().catch(() => null);
        await AsyncStorage.removeItem('cached_user');
        api.setMemberScope(Boolean(parsedUser));
        setUser(parsedUser);
        const activeUserId = parsedUser?.id ?? GUEST_CACHE_ID;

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
        setReady(true);
      }
    };

    loadCachedData();
  }, []);

  const clearAccount = useCallback(() => {
    refreshVersion.current += 1;
    api.setMemberScope(false);
    setUser(null);
    setIngredients([]);
    setRecipes([]);
    setExpiredIngredients([]);
    setAdminUsers([]);
    setAdminStats(null);
    setAdminAuditLogs([]);
  }, []);

  // Load all ingredients and recipes using the active userId ('guest' or authenticated UUID)
  const refreshData = useCallback(async (overrideUser?: User | null) => {
    const currentUser = overrideUser !== undefined ? overrideUser : user;
    if (currentUser?.requires_password_change) return;
    const version = ++refreshVersion.current;
    // Only show spinner on first boot with no cache
    if (ingredients.length === 0 && recipes.length === 0) {
      setIsLoading(true);
    }
    setError(null);
    const activeUserId = currentUser?.id ?? GUEST_CACHE_ID;
    const scope = currentUser ? 'member' : 'guest';
    try {
      const [ings, recs, dict, status, expired] = await Promise.all([
        api.getIngredients(scope),
        api.getRecipes(scope),
        api.getSharedDictionary().catch(() => ({})),
        api.getStatus().catch(() => null),
        api.getExpiredIngredients(scope)
      ]);
      if (version !== refreshVersion.current) return;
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
      if (version !== refreshVersion.current) return;
      if (err instanceof SessionExpired && currentUser) {
        await api.restoreSession().catch(() => null);
        if (version !== refreshVersion.current) return;
        clearAccount();
        setError('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
        return;
      }
      console.warn('[Store] Error loading data from backend API, using local cache:', err.message);
      setIsOffline(true);
      setError('โหมดออฟไลน์: ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์หลังบ้านได้');
    } finally {
      if (version === refreshVersion.current) setIsLoading(false);
    }
  }, [user, ingredients.length, recipes.length, clearAccount]);

  // Poll server status to detect backend nodemon restarts
  useEffect(() => {
    if (!ready) return;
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
  }, [ready, backendStartTime, refreshData]);

  // Auth operations
  const enterMemberSession = async (member: User) => {
    clearAccount();
    if (!member.requires_password_change) {
      try {
        await api.syncData();
        await Promise.all([
          AsyncStorage.removeItem(`cached_ingredients_${GUEST_CACHE_ID}`),
          AsyncStorage.removeItem(`cached_recipes_${GUEST_CACHE_ID}`),
        ]);
      } catch {
        console.warn('[Sync] Guest data is still available on this device');
      }
    }
    api.setMemberScope(true);
    setUser(member);
    setIsLoading(false);
    await refreshData(member);
  };

  const loginUser = async (email: string, password?: string) => {
    try {
      setError(null);
      const loggedUser = await api.login({ email, password });

      await enterMemberSession(loggedUser);
    } catch (err: any) {
      setError(err.message || 'อีเมลหรือรหัสผ่านไม่ถูกต้อง');
      throw err;
    }
  };

  const registerUser = async (email: string, password: string, name: string) => {
    try {
      setError(null);
      const registeredUser = await api.register({ email, password, name });

      await enterMemberSession(registeredUser);
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถสมัครสมาชิกได้');
      throw err;
    }
  };

  const logoutUser = async () => {
    await api.logout();
    clearAccount();
    await refreshData(null);
  };

  const updateProfileUser = async (email: string, name: string) => {
    if (!user) return;
    try {
      setError(null);
      const updatedUser = await api.updateProfile({ email, name });
      setUser(updatedUser);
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
      await api.changePassword({ currentPassword, newPassword });
      const updatedUser = { ...user, requires_password_change: false };
      if (user.requires_password_change) await enterMemberSession(updatedUser);
      else setUser(updatedUser);
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถเปลี่ยนรหัสผ่านได้');
      throw err;
    }
  };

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
    try {
      await api.clearAllExpiredIngredients();
      await refreshData();
    } catch (err: any) {
      setError('ไม่สามารถล้างประวัติได้');
      throw err;
    }
  };

  // Toggle recipe favorite
  const toggleFavorite = async (recipeId: string) => {
    try {
      const isFav = await api.toggleFavorite(recipeId);
      setRecipes((prev) =>
        prev.map((r) => (r.id === recipeId ? { ...r, is_favorite: isFav } : r))
      );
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
    imageUri?: string;
  }) => {
    try {
      await api.addCustomRecipe(data);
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
    try {
      await api.updateCustomRecipe(recipeId, data);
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
        api.adminGetUsers(),
        api.adminGetStats(),
        api.adminGetAuditLogs().catch(() => [] as AuditLog[])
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
      await api.adminToggleBanUser(targetUserId, isBanned);
      await loadAdminData();
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถอัปเดตสถานะการแบนได้');
      throw err;
    }
  };

  const deleteUser = async (targetUserId: string) => {
    if (!user || user.role !== 'admin') return;
    try {
      await api.adminDeleteUser(targetUserId);
      await loadAdminData();
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถลบผู้ใช้งานได้');
      throw err;
    }
  };

  const toggleRecipeActive = async (recipeId: string, isActive: boolean) => {
    if (!user || user.role !== 'admin') return;
    try {
      await api.adminToggleRecipe(recipeId, isActive);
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
      await api.deleteRecipe(recipeId);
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
