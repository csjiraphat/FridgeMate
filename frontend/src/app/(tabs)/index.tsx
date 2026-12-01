import React, { useState, useMemo, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  ActivityIndicator,
  useColorScheme,
  KeyboardAvoidingView,
  Platform,
  Alert,
  TextInput,
} from 'react-native';
import { useFridge } from '@/store/FridgeStore';
import { Colors } from '@/constants/Colors';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuditCategory } from '@/services/api';
import { needsExpiryAlert } from '@/utils/ingredientExpiry';
import { auditCategoryLabels, getLogCategory, getLogActor, getLogTarget, getLogRiskLevel, isHighRiskSecurityLog } from '@/utils/auditLogs';

// Modular Components
import { SearchBar } from '@/components/common/SearchBar';
import { ExpiryAlertBanner } from '@/components/fridge/ExpiryAlertBanner';
import { QuickAddCard } from '@/components/fridge/QuickAddCard';
import { CategorySelector } from '@/components/fridge/CategorySelector';
import { IngredientCard } from '@/components/fridge/IngredientCard';
import { CustomAlertModal } from '@/components/common/CustomAlertModal';

import { RefreshControl } from 'react-native';

export default function InventoryScreen() {
  const { 
    ingredients, 
    expiredIngredients,
    isLoading, 
    addIngredient, 
    updateIngredient, 
    deleteIngredient, 
    user, 
    adminStats, 
    adminAuditLogs, 
    loadAdminData,
    adminUsers,
    recipes,
    banUser,
    deleteUser,
    toggleRecipeActive,
    deleteRecipe
  } = useFridge();
  const router = useRouter();
  const { added } = useLocalSearchParams<{ added?: string }>();
  const [quickAddState, setQuickAddState] = useState<'unopened' | 'expanded' | 'collapsed'>('unopened');
  const showQuickAdd = quickAddState === 'expanded';
  const colorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = Colors[colorScheme];

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [refreshing, setRefreshing] = useState(false);

  // Admin Navigation Sub-tab
  const [adminTab, setAdminTab] = useState<'overview' | 'users' | 'logs'>('overview');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Admin Members search/filter/sort state
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'active' | 'banned'>('all');
  const [userSort, setUserSort] = useState<'latest' | 'name-asc' | 'name-desc'>('latest');

  // Admin Audit Logs search/filter/sort state
  const [logSearch, setLogSearch] = useState('');
  const [logCategoryFilter, setLogCategoryFilter] = useState<'all' | AuditCategory>('all');
  const [logRiskFilter, setLogRiskFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [logDateFilter, setLogDateFilter] = useState<'all' | 'today' | '3days' | '7days' | '30days'>('all');
  const [logHighRiskOnly, setLogHighRiskOnly] = useState(false);
  const [logSort, setLogSort] = useState<'latest' | 'oldest'>('latest');
  const [logUserEmailFilter, setLogUserEmailFilter] = useState<string | null>(null);

  // Custom Alert Modal State
  const [alertConfig, setAlertConfig] = useState<{
    visible: boolean;
    title: string;
    message: string;
    icon: keyof typeof Ionicons.glyphMap;
    iconColor?: string;
    confirmText?: string;
    cancelText?: string;
    confirmColor?: string;
    onConfirm?: () => void;
  }>({
    visible: false,
    title: '',
    message: '',
    icon: 'information-circle-outline',
  });

  const showAlert = useCallback((config: {
    title: string;
    message: string;
    icon: keyof typeof Ionicons.glyphMap;
    iconColor?: string;
    confirmText?: string;
    cancelText?: string;
    confirmColor?: string;
    onConfirm?: () => void;
  }) => {
    setAlertConfig({
      visible: true,
      ...config,
    });
  }, []);

  const closeAlert = useCallback(() => {
    setAlertConfig((prev) => ({ ...prev, visible: false }));
  }, []);

  // Memoized filtered and sorted admin users
  const processedAdminUsers = useMemo(() => {
    let result = [...adminUsers];

    // Search filter
    if (userSearch.trim()) {
      const q = userSearch.toLowerCase().trim();
      result = result.filter(u => 
        u.name.toLowerCase().includes(q) || 
        u.email.toLowerCase().includes(q)
      );
    }

    // Status filter
    if (userFilter === 'active') {
      result = result.filter(u => !u.is_banned);
    } else if (userFilter === 'banned') {
      result = result.filter(u => u.is_banned);
    }

    // Sorting
    if (userSort === 'name-asc') {
      result.sort((a, b) => a.name.localeCompare(b.name, 'th'));
    } else if (userSort === 'name-desc') {
      result.sort((a, b) => b.name.localeCompare(a.name, 'th'));
    } else {
      // Default: Latest Registered
      result.sort((a, b) => {
        const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
        return dateB - dateA;
      });
    }

    return result;
  }, [adminUsers, userSearch, userFilter, userSort]);

  // Identify high-risk individuals (who have triggered HIGH risk actions)
  const highRiskEmails = useMemo(() => {
    const set = new Set<string>();
    adminAuditLogs.forEach(log => {
      if (isHighRiskSecurityLog(log)) {
        const email = getLogTarget(log);
        if (email) set.add(email.toLowerCase().trim());
      }
    });
    return set;
  }, [adminAuditLogs]);

  // Processed and filtered audit logs
  const processedAuditLogs = useMemo(() => {
    let result = [...adminAuditLogs];
    if (logCategoryFilter !== 'all') {
      result = result.filter(log => getLogCategory(log) === logCategoryFilter);
    }

    // 1. Risk Level Filter
    if (logRiskFilter !== 'all') {
      result = result.filter(log => getLogRiskLevel(log).toLowerCase() === logRiskFilter);
    }

    // 2. High-Risk Individuals Filter
    if (logHighRiskOnly) {
      result = result.filter(log => {
        const email = getLogTarget(log);
        return getLogCategory(log) === 'SECURITY' && !!email && highRiskEmails.has(email.toLowerCase().trim());
      });
    }

    // 3. Date Range Filter
    if (logDateFilter !== 'all') {
      const now = Date.now();
      result = result.filter(log => {
        const logTime = new Date(log.created_at).getTime();
        const diffMs = now - logTime;
        if (logDateFilter === 'today') {
          return diffMs <= 24 * 60 * 60 * 1000;
        } else if (logDateFilter === '3days') {
          return diffMs <= 3 * 24 * 60 * 60 * 1000;
        } else if (logDateFilter === '7days') {
          return diffMs <= 7 * 24 * 60 * 60 * 1000;
        } else if (logDateFilter === '30days') {
          return diffMs <= 30 * 24 * 60 * 60 * 1000;
        }
        return true;
      });
    }

    // 3.5. Specific User Email Filter
    if (logUserEmailFilter) {
      result = result.filter(log => {
        const email = getLogTarget(log);
        return email ? email.toLowerCase().trim() === logUserEmailFilter.toLowerCase().trim() : false;
      });
    }

    // 4. Text Search Filter
    if (logSearch.trim()) {
      const q = logSearch.toLowerCase().trim();
      result = result.filter(log => 
        log.details.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        getLogActor(log).toLowerCase().includes(q) ||
        getLogTarget(log).toLowerCase().includes(q)
      );
    }

    // 5. Sorting
    result.sort((a, b) => {
      const timeA = new Date(a.created_at).getTime();
      const timeB = new Date(b.created_at).getTime();
      return logSort === 'latest' ? timeB - timeA : timeA - timeB;
    });

    return result;
  }, [adminAuditLogs, logCategoryFilter, logRiskFilter, logHighRiskOnly, logDateFilter, logUserEmailFilter, logSearch, logSort, highRiskEmails]);

  // Audit logs stats overview
  const logStats = useMemo(() => {
    let total = adminAuditLogs.length;
    let high = 0;
    let medium = 0;
    let low = 0;
    adminAuditLogs.forEach(log => {
      const level = getLogRiskLevel(log);
      if (level === 'HIGH') high++;
      else if (level === 'MEDIUM') medium++;
      else if (level === 'LOW') low++;
    });
    return { total, high, medium, low };
  }, [adminAuditLogs]);

  // Aggregate high-risk user statistics
  const highRiskUsersStats = useMemo(() => {
    const map = new Map<string, { email: string; count: number; name: string }>();
    adminAuditLogs.forEach(log => {
      if (isHighRiskSecurityLog(log)) {
        const email = getLogTarget(log);
        if (email) {
          const key = email.toLowerCase().trim();
          
          const knownUser = adminUsers.find(u => u.email.toLowerCase() === key);
          const userName = knownUser?.name || email.split('@')[0];
          
          const existing = map.get(key);
          if (existing) {
            existing.count += 1;
          } else {
            map.set(key, { email, count: 1, name: userName });
          }
        }
      }
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [adminAuditLogs, adminUsers]);

  // Filtered ingredients
  const filteredIngredients = useMemo(() => {
    return ingredients.filter((item) => {
      const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [ingredients, searchQuery, selectedCategory]);

  const expiringSoonItems = useMemo(() => ingredients.filter(needsExpiryAlert), [ingredients]);

  // Thai Date formatting helper
  const getThaiDateString = () => {
    const d = new Date();
    const days = ['วันอาทิตย์', 'วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์'];
    const months = [
      'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
      'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
    ];
    return `${days[d.getDay()]}ที่ ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear() + 543}`;
  };

  // Log Time formatting helper
  const formatLogTime = (isoString: string) => {
    try {
      const d = new Date(isoString);
      const timeStr = d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', hour12: false });
      const dateStr = d.toLocaleDateString('th-TH', { day: '2-digit', month: 'short' });
      return `${dateStr} ${timeStr} น.`;
    } catch (e) {
      return 'เมื่อสักครู่';
    }
  };

  const getLogIconConfig = (action: string) => {
    switch (action) {
      case 'BAN_USER':
        return { name: 'ban' as const, color: '#E07A5F', bg: '#E07A5F15' };
      case 'UNBAN_USER':
        return { name: 'checkmark-circle' as const, color: '#81B29A', bg: '#81B29A15' };
      case 'DELETE_USER':
        return { name: 'trash' as const, color: '#2F3E46', bg: '#2F3E4615' };
      case 'CREATE_RECIPE':
        return { name: 'add-circle' as const, color: '#F2CC8F', bg: '#F2CC8F20' };
      case 'ACTIVATE_RECIPE':
        return { name: 'eye' as const, color: '#81B29A', bg: '#81B29A15' };
      case 'DEACTIVATE_RECIPE':
        return { name: 'eye-off' as const, color: '#888888', bg: '#E0E0E050' };
      case 'DELETE_RECIPE':
        return { name: 'close-circle' as const, color: '#E07A5F', bg: '#E07A5F15' };
      case 'SUSPICIOUS_AI_USAGE':
        return { name: 'warning' as const, color: '#E07A5F', bg: '#E07A5F15' };
      case 'USER_LOGIN':
        return { name: 'log-in' as const, color: '#81B29A', bg: '#81B29A15' };
      case 'LOGIN_FAILED':
        return { name: 'key' as const, color: '#D4A373', bg: '#D4A37320' };
      case 'TEMP_PASSWORD_LOGIN':
        return { name: 'key-outline' as const, color: '#D4A373', bg: '#D4A37320' };
      case 'LOGIN_LOCKOUT':
        return { name: 'lock-closed' as const, color: '#E07A5F', bg: '#E07A5F15' };
      case 'LOGIN_SPAM_LIMIT':
        return { name: 'warning' as const, color: '#E07A5F', bg: '#E07A5F15' };
      default:
        return { name: 'shield' as const, color: '#3D5A80', bg: '#3D5A8015' };
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      if (user?.role === 'admin') {
        await loadAdminData();
      }
    } catch (e) {
      console.warn(e);
    } finally {
      setRefreshing(false);
    }
  };

  const isAdmin = user?.role === 'admin';

  // Admin Action Handlers with confirmations
  const handleBanUser = (targetUserId: string, targetUserName: string, currentBanStatus: boolean) => {
    const actionText = currentBanStatus ? 'ปลดแบน' : 'ระงับการใช้งาน (แบน)';
    showAlert({
      title: 'ยืนยันการดำเนินการ',
      message: `คุณต้องการที่จะ ${actionText} ผู้ใช้ "${targetUserName}" หรือไม่?`,
      icon: 'ban',
      iconColor: currentBanStatus ? colors.status.fresh : colors.notification,
      confirmText: 'ยืนยัน',
      cancelText: 'ยกเลิก',
      confirmColor: currentBanStatus ? colors.status.fresh : colors.notification,
      onConfirm: async () => {
        closeAlert();
        setActionLoading(targetUserId);
        try {
          await banUser(targetUserId, !currentBanStatus);
          showAlert({
            title: 'สำเร็จ',
            message: `${actionText} ผู้ใช้งานเรียบร้อยแล้ว`,
            icon: 'checkmark-circle-outline',
            iconColor: colors.status.fresh,
          });
        } catch (err: any) {
          showAlert({
            title: 'เกิดข้อผิดพลาด',
            message: err.message || 'ไม่สามารถทำรายการได้',
            icon: 'close-circle-outline',
            iconColor: colors.notification,
          });
        } finally {
          setActionLoading(null);
        }
      }
    });
  };

  const handleDeleteUser = (targetUserId: string, targetUserName: string) => {
    showAlert({
      title: 'ยืนยันการลบผู้ใช้',
      message: `คำเตือน: การลบผู้ใช้ "${targetUserName}" จะล้างข้อมูลตู้เย็นและสูตรอาหารของเขาทั้งหมดออกจากฐานข้อมูลอย่างถาวรและไม่สามารถกู้คืนได้ คุณต้องการลบหรือไม่?`,
      icon: 'trash',
      iconColor: '#4A5759',
      confirmText: 'ลบข้อมูลถาวร',
      cancelText: 'ยกเลิก',
      confirmColor: '#4A5759',
      onConfirm: async () => {
        closeAlert();
        setActionLoading(targetUserId);
        try {
          await deleteUser(targetUserId);
          showAlert({
            title: 'สำเร็จ',
            message: 'ลบผู้ใช้รายนี้ออกจากระบบสำเร็จแล้ว',
            icon: 'checkmark-circle-outline',
            iconColor: colors.status.fresh,
          });
        } catch (err: any) {
          showAlert({
            title: 'เกิดข้อผิดพลาด',
            message: err.message || 'ไม่สามารถทำรายการได้',
            icon: 'close-circle-outline',
            iconColor: colors.notification,
          });
        } finally {
          setActionLoading(null);
        }
      }
    });
  };

  const handleToggleRecipe = async (recipeId: string, title: string, currentActiveStatus: boolean) => {
    setActionLoading(recipeId);
    try {
      await toggleRecipeActive(recipeId, !currentActiveStatus);
    } catch (err: any) {
      showAlert({
        title: 'เกิดข้อผิดพลาด',
        message: err.message || 'ไม่สามารถปรับเปลี่ยนสถานะได้',
        icon: 'close-circle-outline',
        iconColor: colors.notification,
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteRecipe = (recipeId: string, title: string) => {
    showAlert({
      title: 'ยืนยันการลบสูตรอาหาร',
      message: `คุณต้องการที่จะลบสูตรอาหารสากล "${title}" ออกจากฐานข้อมูลส่วนกลางทั้งหมดหรือไม่?`,
      icon: 'close-circle',
      iconColor: colors.notification,
      confirmText: 'ลบสูตรอาหาร',
      cancelText: 'ยกเลิก',
      confirmColor: colors.notification,
      onConfirm: async () => {
        closeAlert();
        setActionLoading(recipeId);
        try {
          await deleteRecipe(recipeId);
          showAlert({
            title: 'สำเร็จ',
            message: 'ลบสูตรอาหารเรียบร้อยแล้ว',
            icon: 'checkmark-circle-outline',
            iconColor: colors.status.fresh,
          });
        } catch (err: any) {
          showAlert({
            title: 'เกิดข้อผิดพลาด',
            message: err.message || 'ไม่สามารถทำรายการได้',
            icon: 'close-circle-outline',
            iconColor: colors.notification,
          });
        } finally {
          setActionLoading(null);
        }
      }
    });
  };

  // --- RENDER ADMIN DASHBOARD ---
  if (isAdmin) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {/* Custom Admin Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.dateText, { color: colors.textMuted }]}>
              {getThaiDateString()} • สิทธิ์ผู้ดูแลระบบ 🛡️
            </Text>
            <Text style={[styles.logoText, { color: colors.text }]}>แผงควบคุมหลัก</Text>
          </View>
          <Pressable
            onPress={() => router.push('/profile')}
            style={[styles.profileAvatar, { borderColor: colors.tint, backgroundColor: colors.tint + '10' }]}
          >
            <Text style={{ fontSize: 20 }}>👨‍💻</Text>
          </Pressable>
        </View>

        {/* Sub-Tabs Navigation */}
        <View style={[styles.tabContainer, { borderColor: colors.border, marginHorizontal: 20, marginBottom: 16 }]}>
          <Pressable
            style={[styles.tabBtn, adminTab === 'overview' && [styles.tabActiveBtn, { backgroundColor: colors.tint }]]}
            onPress={() => setAdminTab('overview')}
          >
            <Ionicons name="bar-chart" size={16} color={adminTab === 'overview' ? '#FFF' : colors.text} />
            <Text style={[styles.tabBtnText, { color: adminTab === 'overview' ? '#FFF' : colors.text }]}>ภาพรวม</Text>
          </Pressable>
          <Pressable
            style={[styles.tabBtn, adminTab === 'users' && [styles.tabActiveBtn, { backgroundColor: colors.tint }]]}
            onPress={() => setAdminTab('users')}
          >
            <Ionicons name="people" size={16} color={adminTab === 'users' ? '#FFF' : colors.text} />
            <Text style={[styles.tabBtnText, { color: adminTab === 'users' ? '#FFF' : colors.text }]}>สมาชิก</Text>
          </Pressable>
          <Pressable
            style={[styles.tabBtn, adminTab === 'logs' && [styles.tabActiveBtn, { backgroundColor: colors.tint }]]}
            onPress={() => setAdminTab('logs')}
          >
            <Ionicons name="document-text" size={16} color={adminTab === 'logs' ? '#FFF' : colors.text} />
            <Text style={[styles.tabBtnText, { color: adminTab === 'logs' ? '#FFF' : colors.text }]}>ประวัติระบบ</Text>
          </Pressable>
        </View>

        <ScrollView 
          contentContainerStyle={{ paddingBottom: 40 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.tint]} />
          }
          keyboardShouldPersistTaps="handled"
        >

          {/* --- TAB CONTENT 1: OVERVIEW & STATS & AUDIT LOGS --- */}
          {adminTab === 'overview' && (
            <>
              {/* Stats Grid Widget */}
              <View style={styles.statsSection}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>สถานะและสถิติรวม</Text>
                
                <View style={styles.gridContainer}>
                  {/* Card 1: Users */}
                  <View style={[styles.statsCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                    <View style={[styles.cardHeaderIcon, { backgroundColor: '#81B29A20' }]}>
                      <Ionicons name="people" size={20} color="#81B29A" />
                    </View>
                    <Text style={[styles.statsNum, { color: colors.text }]}>
                      {adminStats?.totalUsers ?? 0}
                    </Text>
                    <Text style={[styles.statsLabel, { color: colors.textMuted }]}>สมาชิกทั้งหมด</Text>
                  </View>

                  {/* Card 2: Banned */}
                  <View style={[styles.statsCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                    <View style={[styles.cardHeaderIcon, { backgroundColor: '#E07A5F20' }]}>
                      <Ionicons name="ban" size={20} color="#E07A5F" />
                    </View>
                    <Text style={[styles.statsNum, { color: colors.text }]}>
                      {adminStats?.bannedUsersCount ?? 0}
                    </Text>
                    <Text style={[styles.statsLabel, { color: colors.textMuted }]}>โดนระงับใช้งาน</Text>
                  </View>

                  {/* Card 3: Recipes */}
                  <View style={[styles.statsCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                    <View style={[styles.cardHeaderIcon, { backgroundColor: '#F2CC8F30' }]}>
                      <Ionicons name="book" size={20} color="#E5BA73" />
                    </View>
                    <Text style={[styles.statsNum, { color: colors.text }]}>
                      {adminStats?.totalRecipes ?? 0}
                    </Text>
                    <Text style={[styles.statsLabel, { color: colors.textMuted }]}>สูตรอาหารสากล</Text>
                  </View>

                  {/* Card 4: Disabled Recipes */}
                  <View style={[styles.statsCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                    <View style={[styles.cardHeaderIcon, { backgroundColor: '#E07A5F1A' }]}>
                      <Ionicons name="eye-off-outline" size={20} color="#E07A5F" />
                    </View>
                    <Text style={[styles.statsNum, { color: colors.text }]}>
                      {adminStats?.disabledRecipesCount ?? 0}
                    </Text>
                    <Text style={[styles.statsLabel, { color: colors.textMuted }]}>สูตรอาหารที่ปิด</Text>
                  </View>
                </View>
              </View>

              {/* Audit Logs Section */}
              <View style={styles.logsSection}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>ประวัติบันทึกการทำงาน (Audit Logs)</Text>
                  <Pressable onPress={onRefresh} style={{ padding: 4 }}>
                    <Ionicons name="refresh" size={16} color={colors.tint} />
                  </Pressable>
                </View>

                {adminAuditLogs.length === 0 ? (
                  <View style={[styles.emptyLogs, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                    <Ionicons name="document-text-outline" size={36} color={colors.textMuted} />
                    <Text style={[styles.emptyLogsText, { color: colors.textMuted }]}>ไม่มีบันทึกประวัติล่าสุด</Text>
                  </View>
                ) : (
                  <View style={styles.logsContainer}>
                    {adminAuditLogs.map((log) => {
                      const iconCfg = getLogIconConfig(log.action);
                      return (
                        <View 
                          key={log.id} 
                          style={[
                            styles.logCard, 
                            { backgroundColor: colors.cardBackground, borderColor: colors.border }
                          ]}
                        >
                          <View style={[styles.logIconWrapper, { backgroundColor: iconCfg.bg }]}>
                            <Ionicons name={iconCfg.name} size={18} color={iconCfg.color} />
                          </View>
                          
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.logDetails, { color: colors.text }]}>
                              {log.details}
                            </Text>
                            <View style={styles.logMeta}>
                              <Text style={[styles.logActor, { color: colors.tint }]}>
                                โดย: {log.admin_email}
                              </Text>
                              <Text style={[styles.logTime, { color: colors.textMuted }]}>
                                {formatLogTime(log.created_at)}
                              </Text>
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            </>
          )}

          {/* --- TAB CONTENT 2: MEMBERS MANAGEMENT --- */}
          {adminTab === 'users' && (
            <View style={{ gap: 12 }}>
              {/* Search & Filters */}
              <View style={[styles.adminSearchContainer]}>
                <TextInput
                  style={[styles.adminSearchInput, { color: colors.text, borderColor: colors.border }]}
                  placeholder="🔍 ค้นหาด้วยชื่อหรืออีเมลผู้ใช้งาน..."
                  placeholderTextColor={colors.textMuted}
                  value={userSearch}
                  onChangeText={setUserSearch}
                />
                
                <View style={styles.filterSortRow}>
                  <View style={styles.filterChips}>
                    {(['all', 'active', 'banned'] as const).map((filterOpt) => {
                      const label = filterOpt === 'all' ? 'ทั้งหมด' : filterOpt === 'active' ? 'ปกติ' : 'ถูกแบน';
                      const isActive = userFilter === filterOpt;
                      return (
                        <Pressable
                          key={filterOpt}
                          onPress={() => setUserFilter(filterOpt)}
                          style={[
                            styles.chip,
                            { borderColor: colors.border },
                            isActive && [styles.chipActive, { backgroundColor: colors.tint }]
                          ]}
                        >
                          <Text style={[styles.chipText, { color: isActive ? '#FFF' : colors.text }]}>
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  
                  <Pressable
                    onPress={() => {
                      setUserSort(prev => prev === 'latest' ? 'name-asc' : prev === 'name-asc' ? 'name-desc' : 'latest');
                    }}
                    style={styles.sortSelectWrapper}
                  >
                    <Ionicons name="swap-vertical" size={14} color={colors.tint} />
                    <Text style={[styles.sortText, { color: colors.text }]}>
                      เรียง: {userSort === 'latest' ? 'ล่าสุด' : userSort === 'name-asc' ? 'ก-ฮ' : 'ฮ-ก'}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* Members List */}
              <View style={styles.adminListContainer}>
                {processedAdminUsers.length === 0 ? (
                  <Text style={[styles.emptyListText, { color: colors.textMuted }]}>ไม่พบผู้ใช้งานในเงื่อนไขการค้นหา</Text>
                ) : (
                  processedAdminUsers.map((item) => (
                    <View key={item.id} style={[styles.adminListItem, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={[styles.listItemTitle, { color: colors.text }]}>{item.name}</Text>
                          {item.is_banned && (
                            <View style={[styles.statusBadge, { backgroundColor: colors.notification }]}>
                              <Text style={styles.statusBadgeText}>ถูกแบน</Text>
                            </View>
                          )}
                        </View>
                        <Text style={[styles.listItemSub, { color: colors.textMuted }]}>{item.email}</Text>
                        {item.created_at && (
                          <Text style={{ fontSize: 9, color: colors.textMuted }}>
                            สมัครเมื่อ: {new Date(item.created_at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })}
                          </Text>
                        )}
                      </View>

                      {/* Action buttons */}
                      <View style={styles.listActionRow}>
                        {actionLoading === item.id ? (
                          <ActivityIndicator color={colors.tint} size="small" />
                        ) : (
                          <>
                            <Pressable
                              style={[
                                styles.actionBtn,
                                { backgroundColor: item.is_banned ? colors.status.fresh : colors.notification }
                              ]}
                              onPress={() => handleBanUser(item.id, item.name, item.is_banned)}
                            >
                              <Ionicons name={item.is_banned ? 'checkmark-circle' : 'ban'} size={14} color="#FFF" />
                              <Text style={styles.actionBtnText}>{item.is_banned ? 'ปลดแบน' : 'แบน'}</Text>
                            </Pressable>

                            <Pressable
                              style={[styles.actionBtn, { backgroundColor: '#4A5759' }]}
                              onPress={() => handleDeleteUser(item.id, item.name)}
                            >
                              <Ionicons name="trash-outline" size={14} color="#FFF" />
                              <Text style={styles.actionBtnText}>ลบ</Text>
                            </Pressable>
                          </>
                        )}
                      </View>
                    </View>
                  ))
                )}
              </View>
            </View>
          )}

          {/* --- TAB CONTENT 3: SYSTEM AUDIT LOGS --- */}
          {adminTab === 'logs' && (
            <View style={{ gap: 12 }}>
              {/* Audit Logs Quick Dashboard Summary */}
              <View style={[styles.logStatsRow, { paddingHorizontal: 20, marginTop: 4 }]}>
                <View style={[styles.logStatPill, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                  <Text style={[styles.logStatLabel, { color: colors.textMuted }]}>บันทึกทั้งหมด</Text>
                  <Text style={[styles.logStatValue, { color: colors.text }]}>{logStats.total}</Text>
                </View>
                <View style={[styles.logStatPill, { backgroundColor: colors.cardBackground, borderColor: colors.notification + '30' }]}>
                  <Text style={[styles.logStatLabel, { color: colors.notification }]}>เสี่ยงสูง 🚨</Text>
                  <Text style={[styles.logStatValue, { color: colors.notification }]}>{logStats.high}</Text>
                </View>
                <View style={[styles.logStatPill, { backgroundColor: colors.cardBackground, borderColor: '#D4A37350' }]}>
                  <Text style={[styles.logStatLabel, { color: '#D4A373' }]}>ปานกลาง ⚠️</Text>
                  <Text style={[styles.logStatValue, { color: '#D4A373' }]}>{logStats.medium}</Text>
                </View>
              </View>

              <Text style={{ color: colors.textMuted, paddingHorizontal: 20, fontSize: 11 }}>
                สถิติจาก {logStats.total} บันทึกที่โหลดล่าสุด · ความเสี่ยงนับเฉพาะเหตุการณ์ความปลอดภัย
              </Text>

              {/* Search & Risk Filter */}
              <View style={[styles.adminSearchContainer]}>
                <TextInput
                  style={[styles.adminSearchInput, { color: colors.text, borderColor: colors.border }]}
                  placeholder="🔍 ค้นหาบันทึกด้วยคำสำคัญ อีเมล หรือกิจกรรม..."
                  placeholderTextColor={colors.textMuted}
                  value={logSearch}
                  onChangeText={setLogSearch}
                />
                
                {/* Event categories separate moderation from account security. */}
                <View style={[styles.filterSortRow, { marginTop: 8 }]}>
                  <Text style={{ fontSize: 11, fontWeight: 'bold', color: colors.textMuted }}>ประเภท:</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChips}>
                    {(['all', ...Object.keys(auditCategoryLabels)] as ('all' | AuditCategory)[]).map(category => (
                      <Pressable key={category} onPress={() => {
                        setLogCategoryFilter(category);
                        setLogRiskFilter('all');
                        setLogHighRiskOnly(false);
                        setLogUserEmailFilter(null);
                      }} style={[styles.chip, { borderColor: colors.border },
                        logCategoryFilter === category && [styles.chipActive, { backgroundColor: colors.tint }]]}>
                        <Text style={[styles.chipText, { color: logCategoryFilter === category ? '#FFF' : colors.text }]}>
                          {category === 'all' ? 'ทั้งหมด' : auditCategoryLabels[category]}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>

                {/* Risk Level Filters */}
                <View style={[styles.filterSortRow, { marginTop: 8 }]}>
                  <Text style={{ fontSize: 11, fontWeight: 'bold', color: colors.textMuted, width: 85 }}>เสี่ยงบัญชี:</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChips}>
                    {(['all', 'high', 'medium', 'low'] as const).map((riskOpt) => {
                      const label = riskOpt === 'all' ? 'ทั้งหมด' : 
                                    riskOpt === 'high' ? 'เสี่ยงสูง 🚨' : 
                                    riskOpt === 'medium' ? 'ปานกลาง ⚠️' : 'เสี่ยงต่ำ 🔍';
                      const isActive = logRiskFilter === riskOpt;
                      
                      let activeColor = colors.tint;
                      if (riskOpt === 'high') activeColor = colors.notification;
                      else if (riskOpt === 'medium') activeColor = '#D4A373';
                      else if (riskOpt === 'low') activeColor = '#81B29A';

                      return (
                        <Pressable
                          key={riskOpt}
                          onPress={() => {
                            setLogRiskFilter(riskOpt);
                            if (riskOpt !== 'all') setLogCategoryFilter('SECURITY');
                          }}
                          style={[
                            styles.chip,
                            { borderColor: colors.border },
                            isActive && [styles.chipActive, { backgroundColor: activeColor }]
                          ]}
                        >
                          <Text style={[styles.chipText, { color: isActive ? '#FFF' : colors.text }]}>
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>

                {/* Date Filters */}
                <View style={[styles.filterSortRow, { marginTop: 8 }]}>
                  <Text style={{ fontSize: 11, fontWeight: 'bold', color: colors.textMuted, width: 85 }}>ช่วงเวลา:</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChips}>
                    {(['all', 'today', '3days', '7days', '30days'] as const).map((dateOpt) => {
                      const label = dateOpt === 'all' ? 'ทั้งหมด' : 
                                    dateOpt === 'today' ? 'วันนี้' : 
                                    dateOpt === '3days' ? '3 วันก่อน' : 
                                    dateOpt === '7days' ? '7 วันก่อน' : '30 วันก่อน';
                      const isActive = logDateFilter === dateOpt;
                      return (
                        <Pressable
                          key={dateOpt}
                          onPress={() => setLogDateFilter(dateOpt)}
                          style={[
                            styles.chip,
                            { borderColor: colors.border },
                            isActive && [styles.chipActive, { backgroundColor: colors.tint }]
                          ]}
                        >
                          <Text style={[styles.chipText, { color: isActive ? '#FFF' : colors.text }]}>
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>

                {/* High Risk Individuals Switcher */}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingHorizontal: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="alert-circle" size={16} color={logHighRiskOnly ? colors.notification : colors.textMuted} />
                    <Text style={{ fontSize: 12, fontWeight: 'bold', color: colors.text }}>เฉพาะบัญชีที่มีเหตุการณ์เสี่ยงสูง</Text>
                  </View>
                  <Pressable 
                    onPress={() => {
                      setLogHighRiskOnly(!logHighRiskOnly);
                      if (!logHighRiskOnly) setLogCategoryFilter('SECURITY');
                    }}
                    style={{
                      width: 44,
                      height: 24,
                      borderRadius: 12,
                      backgroundColor: logHighRiskOnly ? colors.notification : colors.border,
                      padding: 2,
                      justifyContent: 'center',
                      alignItems: logHighRiskOnly ? 'flex-end' : 'flex-start'
                    }}
                  >
                    <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFF' }} />
                  </Pressable>
                </View>

                {/* High-Risk Individuals Drilling List */}
                {highRiskUsersStats.length > 0 && (
                  <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: colors.border + '40', paddingTop: 12 }}>
                    <Text style={{ fontSize: 11, fontWeight: 'bold', color: colors.textMuted, marginBottom: 8 }}>
                      บัญชีที่มีเหตุการณ์เสี่ยงสูง (แตะเพื่อดูประวัติ):
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }}>
                      {highRiskUsersStats.map((item) => {
                        const isSelected = logUserEmailFilter?.toLowerCase() === item.email.toLowerCase();
                        return (
                          <Pressable
                            key={item.email}
                            onPress={() => {
                              setLogUserEmailFilter(isSelected ? null : item.email);
                              setLogCategoryFilter('SECURITY');
                              setLogRiskFilter('all');
                            }}
                            style={[
                              styles.highRiskUserCard,
                              { 
                                backgroundColor: isSelected ? colors.notification + '15' : colors.cardBackground, 
                                borderColor: isSelected ? colors.notification : colors.border 
                              }
                            ]}
                          >
                            <View style={[styles.highRiskAvatar, { backgroundColor: colors.notification + '20' }]}>
                              <Ionicons name="person" size={10} color={colors.notification} />
                            </View>
                            <View style={{ gap: 1, maxWidth: 120 }}>
                              <Text style={[styles.highRiskName, { color: colors.text }]} numberOfLines={1}>
                                {item.name}
                              </Text>
                              <Text style={[styles.highRiskEmail, { color: colors.textMuted }]} numberOfLines={1}>
                                {item.email}
                              </Text>
                            </View>
                            <View style={[styles.warningPill, { backgroundColor: colors.notification }]}>
                              <Text style={styles.warningPillText}>{item.count}</Text>
                            </View>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                )}

                {/* Active Specific User Filter Indicator */}
                {logUserEmailFilter && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                    <View style={[styles.activeUserBadge, { backgroundColor: colors.notification + '15', borderColor: colors.notification }]}>
                      <Text style={[styles.activeUserBadgeText, { color: colors.notification }]}>
                        กรองเฉพาะ: {logUserEmailFilter}
                      </Text>
                      <Pressable onPress={() => setLogUserEmailFilter(null)} style={{ padding: 2 }}>
                        <Ionicons name="close-circle" size={14} color={colors.notification} />
                      </Pressable>
                    </View>
                  </View>
                )}

                {/* Sorting and log count */}
                <View style={[styles.filterSortRow, { marginTop: 12, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, justifyContent: 'space-between' }]}>
                  <Text style={{ fontSize: 11, fontWeight: 'bold', color: colors.textMuted }}>
                    พบ {processedAuditLogs.length} บันทึกกิจกรรม
                  </Text>
                  
                  <Pressable
                    onPress={() => {
                      setLogSort(prev => prev === 'latest' ? 'oldest' : 'latest');
                    }}
                    style={styles.sortSelectWrapper}
                  >
                    <Ionicons name="swap-vertical" size={14} color={colors.tint} />
                    <Text style={[styles.sortText, { color: colors.text }]}>
                      เรียง: {logSort === 'latest' ? 'ล่าสุด' : 'เก่าสุด'}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* Logs List */}
              <View style={styles.adminListContainer}>
                {processedAuditLogs.length === 0 ? (
                  <View style={[styles.emptyLogs, { backgroundColor: colors.cardBackground, borderColor: colors.border, paddingVertical: 40 }]}>
                    <Ionicons name="document-text-outline" size={40} color={colors.textMuted} />
                    <Text style={[styles.emptyLogsText, { color: colors.textMuted, marginTop: 8 }]}>ไม่พบข้อมูลในเงื่อนไขการกรอง</Text>
                  </View>
                ) : (
                  processedAuditLogs.map((log) => {
                    const iconCfg = getLogIconConfig(log.action);
                    const risk = getLogRiskLevel(log);
                    
                    let riskColor = colors.textMuted;
                    let riskBg = colors.border + '30';
                    let riskText = risk === 'NONE' ? auditCategoryLabels[getLogCategory(log)] : 'เสี่ยงต่ำ';
                    if (risk === 'HIGH') {
                      riskColor = colors.notification;
                      riskBg = colors.notification + '12';
                      riskText = 'เสี่ยงสูง 🚨';
                    } else if (risk === 'MEDIUM') {
                      riskColor = '#D4A373';
                      riskBg = '#D4A37320';
                      riskText = 'ปานกลาง ⚠️';
                    }

                    const targetEmail = getLogTarget(log);
                    const isSpammer = getLogCategory(log) === 'SECURITY' && targetEmail && highRiskEmails.has(targetEmail.toLowerCase().trim());

                    return (
                      <View 
                        key={log.id} 
                        style={[
                          styles.logCard, 
                          { 
                            backgroundColor: colors.cardBackground, 
                            borderColor: risk === 'HIGH' ? colors.notification : colors.border,
                            borderWidth: 1.5,
                            flexDirection: 'column',
                            alignItems: 'stretch'
                          }
                        ]}
                      >
                        {/* Risk level badge */}
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <View style={[styles.statusBadge, { backgroundColor: riskColor }]}>
                              <Text style={styles.statusBadgeText}>{log.action}</Text>
                            </View>
                            {isSpammer && (
                              <View style={[styles.statusBadge, { backgroundColor: '#FFD166' }]}>
                                <Text style={[styles.statusBadgeText, { color: '#2F3E46' }]}>มีเหตุการณ์เสี่ยงสูง</Text>
                              </View>
                            )}
                          </View>
                          <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: riskBg }}>
                            <Text style={{ fontSize: 9, fontWeight: 'bold', color: riskColor }}>{riskText}</Text>
                          </View>
                        </View>

                        <Text style={[styles.logDetails, { color: colors.text, fontSize: 13, lineHeight: 18, marginVertical: 4 }]}>
                          {log.details}
                        </Text>
                        
                        <View style={[styles.logMeta, { borderTopWidth: 1, borderTopColor: colors.border + '40', paddingTop: 6, marginTop: 4 }]}>
                          <Text style={[styles.logActor, { color: colors.tint, fontSize: 10, flex: 1, flexShrink: 1 }]}>
                            ผู้ดำเนินการ: {getLogActor(log)}{'\n'}
                            บัญชีที่เกี่ยวข้อง: {targetEmail || 'ไม่ระบุ/ไม่เกี่ยวกับบัญชี'}
                          </Text>
                          <Text style={[styles.logTime, { color: colors.textMuted, fontSize: 10 }]}>
                            {formatLogTime(log.created_at)}
                          </Text>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            </View>
          )}
        </ScrollView>

        <CustomAlertModal
          visible={alertConfig.visible}
          title={alertConfig.title}
          message={alertConfig.message}
          icon={alertConfig.icon}
          iconColor={alertConfig.iconColor}
          confirmText={alertConfig.confirmText}
          cancelText={alertConfig.cancelText}
          confirmColor={alertConfig.confirmColor}
          onConfirm={alertConfig.onConfirm}
          onClose={closeAlert}
          colors={colors}
        />
      </View>
    );
  }

  // --- RENDER STANDARD USER INVENTORY ---
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Custom Premium Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.dateText, { color: colors.textMuted }]}>
            {getThaiDateString()} {user ? `• สวัสดี, ${user.name} 👋` : '• ผู้เยี่ยมชม ☁️'}
          </Text>
          <Text style={[styles.logoText, { color: colors.text }]}>FridgeMate 🥦</Text>
        </View>
        
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable
            onPress={() => router.push('/expiry-center')}
            style={({ pressed }) => [
              styles.notificationBell,
              { 
                borderColor: colors.border, 
                backgroundColor: colors.cardBackground,
                opacity: pressed ? 0.7 : 1 
              }
            ]}
          >
            <Ionicons name="notifications-outline" size={22} color={colors.text} />
            {expiringSoonItems.length > 0 && (
              <View style={[styles.bellBadge, { backgroundColor: colors.notification }]} />
            )}
          </Pressable>

          {user ? (
            <Pressable
              onPress={() => router.push('/profile')}
              style={[styles.profileAvatar, { borderColor: colors.tint }]}
            >
              <Text style={{ fontSize: 20 }}>👨‍🍳</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => router.push('/auth/login')}
              style={[
                styles.profileAvatar,
                { borderColor: colors.tint, backgroundColor: colors.tint + '15' }
              ]}
            >
              <Ionicons name="person-outline" size={20} color={colors.tint} />
            </Pressable>
          )}
        </View>
      </View>

      <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">

        {expiringSoonItems.length > 0 && (
          <Pressable accessibilityRole="button" onPress={() => router.push('/expiry-center')}>
            <ExpiryAlertBanner items={expiringSoonItems} colors={colors} />
          </Pressable>
        )}

        {!!added && (
          <View style={[styles.addedBanner, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
            <Ionicons name="checkmark-circle-outline" size={20} color={colors.text} />
            <Text accessibilityLiveRegion="polite" aria-live="polite" style={[styles.addedMessage, { color: colors.text }]}>
              เพิ่ม «{added}» เข้าตู้เย็นแล้ว
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="ปิดข้อความยืนยันการเพิ่ม" style={styles.dismissAdded}
              onPress={() => router.setParams({ added: '' })}>
              <Ionicons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>
        )}

        <SearchBar value={searchQuery} onChangeText={setSearchQuery} colors={colors} />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showQuickAdd }}
          onPress={() => setQuickAddState(showQuickAdd ? 'collapsed' : 'expanded')}
          style={[styles.quickAddToggle, { backgroundColor: colors.tint }]}
        >
          <Ionicons name={showQuickAdd ? 'chevron-up' : 'add'} size={20} color={colors.onTint} />
          <Text style={[styles.quickAddLabel, { color: colors.onTint }]}>{showQuickAdd ? 'ซ่อนฟอร์มเพิ่มเอง' : 'เพิ่มเอง'}</Text>
        </Pressable>
        {quickAddState !== 'unopened' && (
          <View style={!showQuickAdd && styles.hiddenQuickAdd} accessibilityElementsHidden={!showQuickAdd}>
            <QuickAddCard onAdd={addIngredient} colors={colors} />
          </View>
        )}

        {/* Categories Selector Component */}
        <CategorySelector
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          colors={colors}
        />

        {/* Inventory List */}
        <View style={styles.listSection}>
          {isLoading ? (
            <ActivityIndicator size="large" color={colors.tint} style={{ marginTop: 20 }} />
          ) : filteredIngredients.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="basket-outline" size={44} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.text }]}>
                {ingredients.length === 0 ? 'ตู้เย็นยังว่าง' : 'ไม่พบรายการที่ตรงกับตัวกรอง'}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: 4, textAlign: 'center' }}>
                {ingredients.length === 0 ? 'กดเพิ่มเองหรือเลือกแท็บสแกนเพื่อเริ่มเพิ่มของ' : 'ลองเปลี่ยนคำค้นหาหรือหมวดหมู่'}
              </Text>
              {ingredients.length > 0 && (
                <Pressable accessibilityRole="button" style={styles.clearFilters}
                  onPress={() => { setSearchQuery(''); setSelectedCategory('All'); }}>
                  <Text style={[styles.quickAddLabel, { color: colors.text }]}>ล้างตัวกรอง</Text>
                </Pressable>
              )}
            </View>
          ) : (
            <View style={styles.listContainer}>
              {filteredIngredients.map((item) => (
                <IngredientCard
                  key={item.id}
                  item={item}
                  onUpdate={updateIngredient}
                  onDelete={deleteIngredient}
                  colors={colors}
                />
              ))}
            </View>
          )}
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.push('/discard-history')} style={styles.discardHistoryLink}>
          <Ionicons name="time-outline" size={16} color={colors.textMuted} />
          <Text style={[styles.discardHistoryLinkText, { color: colors.text }]}>
            ประวัติการทิ้ง{expiredIngredients.length > 0 ? ' (' + expiredIngredients.length + ')' : ''}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
        </Pressable>
        <View style={{ height: 40 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  quickAddToggle: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, minHeight: 48,
    marginHorizontal: 20, marginBottom: 12, paddingHorizontal: 14, borderRadius: 12,
  },
  quickAddLabel: { fontSize: 14, fontWeight: '700' },
  hiddenQuickAdd: { display: 'none' },
  addedBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 20, marginBottom: 12,
    paddingLeft: 12, borderRadius: 12, borderWidth: 1,
  },
  addedMessage: { flex: 1, fontSize: 14, fontWeight: '600', paddingVertical: 8 },
  dismissAdded: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  clearFilters: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 },
  discardHistoryLink: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  discardHistoryLinkText: {
    fontSize: 12,
    fontWeight: '700',
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 60 : 40,
    paddingBottom: 16,
  },
  dateText: {
    fontSize: 12,
    fontWeight: '600',
  },
  logoText: {
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  profileAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF',
  },
  notificationBell: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  bellBadge: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  listSection: {
    paddingHorizontal: 20,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  listContainer: {
    gap: 12,
  },
  // Admin Styles
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 12,
    letterSpacing: -0.3,
  },
  statsSection: {
    paddingHorizontal: 20,
    marginTop: 8,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  statsCard: {
    width: '48%',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
  },
  cardHeaderIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  statsNum: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  statsLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
  logsSection: {
    paddingHorizontal: 20,
    marginTop: 24,
  },
  emptyLogs: {
    padding: 40,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyLogsText: {
    fontSize: 13,
    fontWeight: '600',
  },
  logsContainer: {
    gap: 10,
  },
  logCard: {
    flexDirection: 'row',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    gap: 12,
  },
  logIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logDetails: {
    fontSize: 13,
    fontWeight: 'bold',
    lineHeight: 18,
  },
  logMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  logActor: {
    fontSize: 10,
    fontWeight: '700',
  },
  logTime: {
    fontSize: 10,
    fontWeight: '500',
  },
  // Admin styles copied from profile.tsx with extra search/filter support
  tabContainer: {
    flexDirection: 'row',
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 4,
    backgroundColor: '#FFF',
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  tabActiveBtn: {
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  adminListContainer: {
    gap: 10,
    marginTop: 6,
    paddingHorizontal: 20,
  },
  emptyListText: {
    textAlign: 'center',
    fontSize: 12,
    paddingVertical: 20,
  },
  adminListItem: {
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  listItemTitle: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  listItemSub: {
    fontSize: 11,
  },
  statusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statusBadgeText: {
    color: '#FFF',
    fontSize: 8,
    fontWeight: 'bold',
  },
  listActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  actionBtnText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  adminSearchContainer: {
    paddingHorizontal: 20,
    marginBottom: 12,
    gap: 8,
  },
  adminSearchInput: {
    height: 40,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
    backgroundColor: '#FFF',
  },
  filterSortRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  filterChips: {
    flexDirection: 'row',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  chipActive: {
    borderColor: 'transparent',
  },
  chipText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  sortSelectWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sortText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  logStatsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  logStatPill: {
    flex: 1,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  logStatLabel: {
    fontSize: 9,
    fontWeight: 'bold',
  },
  logStatValue: {
    fontSize: 16,
    fontWeight: '900',
  },
  highRiskUserCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1.5,
    gap: 8,
    minWidth: 160,
  },
  highRiskAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  highRiskName: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  highRiskEmail: {
    fontSize: 8,
  },
  warningPill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 8,
  },
  warningPillText: {
    color: '#FFF',
    fontSize: 8,
    fontWeight: 'bold',
  },
  activeUserBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 8,
    paddingRight: 4,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  activeUserBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
});

