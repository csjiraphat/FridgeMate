import React, { useState, useMemo } from 'react';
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
import { useRouter } from 'expo-router';

// Modular Components
import { SearchBar } from '@/components/common/SearchBar';
import { ExpiryAlertBanner } from '@/components/fridge/ExpiryAlertBanner';
import { QuickAddCard } from '@/components/fridge/QuickAddCard';
import { CategorySelector } from '@/components/fridge/CategorySelector';
import { IngredientCard } from '@/components/fridge/IngredientCard';

import { RefreshControl } from 'react-native';

export default function InventoryScreen() {
  const { 
    ingredients, 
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
  const colorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = Colors[colorScheme];

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [refreshing, setRefreshing] = useState(false);

  // Admin Navigation Sub-tab
  const [adminTab, setAdminTab] = useState<'overview' | 'users' | 'recipes'>('overview');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Admin Members search/filter/sort state
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'active' | 'banned'>('all');
  const [userSort, setUserSort] = useState<'latest' | 'name-asc' | 'name-desc'>('latest');

  // Admin Recipes search/filter/sort state
  const [recipeSearch, setRecipeSearch] = useState('');
  const [recipeFilter, setRecipeFilter] = useState<'all' | 'active' | 'disabled' | 'global' | 'personal'>('all');
  const [recipeSort, setRecipeSort] = useState<'latest' | 'title-asc' | 'title-desc'>('latest');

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

  // Memoized filtered and sorted admin recipes
  const processedAdminRecipes = useMemo(() => {
    let result = [...recipes];

    // Search filter
    if (recipeSearch.trim()) {
      const q = recipeSearch.toLowerCase().trim();
      result = result.filter(r => 
        r.title.toLowerCase().includes(q) || 
        (r.ingredients && r.ingredients.some(ing => ing.name.toLowerCase().includes(q)))
      );
    }

    // Status/Type filter
    if (recipeFilter === 'active') {
      result = result.filter(r => r.is_active);
    } else if (recipeFilter === 'disabled') {
      result = result.filter(r => !r.is_active);
    } else if (recipeFilter === 'global') {
      result = result.filter(r => r.is_global);
    } else if (recipeFilter === 'personal') {
      result = result.filter(r => !r.is_global);
    }

    // Sorting
    if (recipeSort === 'title-asc') {
      result.sort((a, b) => a.title.localeCompare(b.title, 'th'));
    } else if (recipeSort === 'title-desc') {
      result.sort((a, b) => b.title.localeCompare(a.title, 'th'));
    } else {
      // Default: Latest created
      result.sort((a, b) => {
        const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
        return dateB - dateA;
      });
    }

    return result;
  }, [recipes, recipeSearch, recipeFilter, recipeSort]);

  // Filtered ingredients
  const filteredIngredients = useMemo(() => {
    return ingredients.filter((item) => {
      const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [ingredients, searchQuery, selectedCategory]);

  // Expiration alert items (days_left <= 3)
  const expiringSoonItems = useMemo(() => {
    return ingredients.filter((item) => (item.days_left !== undefined && item.days_left <= 3));
  }, [ingredients]);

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
    Alert.alert(
      'ยืนยันการดำเนินการ',
      `คุณต้องการที่จะ ${actionText} ผู้ใช้ "${targetUserName}" หรือไม่?`,
      [
        { text: 'ยกเลิก', style: 'cancel' },
        {
          text: 'ยืนยัน',
          style: currentBanStatus ? 'default' : 'destructive',
          onPress: async () => {
            setActionLoading(targetUserId);
            try {
              await banUser(targetUserId, !currentBanStatus);
              Alert.alert('สำเร็จ', `${actionText} ผู้ใช้งานเรียบร้อยแล้ว`);
            } catch (err: any) {
              Alert.alert('เกิดข้อผิดพลาด', err.message || 'ไม่สามารถทำรายการได้');
            } finally {
              setActionLoading(null);
            }
          }
        }
      ]
    );
  };

  const handleDeleteUser = (targetUserId: string, targetUserName: string) => {
    Alert.alert(
      'ยืนยันการลบผู้ใช้',
      `คำเตือน: การลบผู้ใช้ "${targetUserName}" จะล้างข้อมูลตู้เย็นและสูตรอาหารของเขาทั้งหมดออกจากฐานข้อมูลอย่างถาวรและไม่สามารถกู้คืนได้ คุณต้องการลบหรือไม่?`,
      [
        { text: 'ยกเลิก', style: 'cancel' },
        {
          text: 'ลบข้อมูลถาวร',
          style: 'destructive',
          onPress: async () => {
            setActionLoading(targetUserId);
            try {
              await deleteUser(targetUserId);
              Alert.alert('สำเร็จ', 'ลบผู้ใช้รายนี้ออกจากระบบสำเร็จแล้ว');
            } catch (err: any) {
              Alert.alert('เกิดข้อผิดพลาด', err.message || 'ไม่สามารถทำรายการได้');
            } finally {
              setActionLoading(null);
            }
          }
        }
      ]
    );
  };

  const handleToggleRecipe = async (recipeId: string, title: string, currentActiveStatus: boolean) => {
    setActionLoading(recipeId);
    try {
      await toggleRecipeActive(recipeId, !currentActiveStatus);
    } catch (err: any) {
      Alert.alert('เกิดข้อผิดพลาด', err.message || 'ไม่สามารถปรับเปลี่ยนสถานะได้');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteRecipe = (recipeId: string, title: string) => {
    Alert.alert(
      'ยืนยันการลบสูตรอาหาร',
      `คุณต้องการที่จะลบสูตรอาหารสากล "${title}" ออกจากฐานข้อมูลส่วนกลางทั้งหมดหรือไม่?`,
      [
        { text: 'ยกเลิก', style: 'cancel' },
        {
          text: 'ลบสูตรอาหาร',
          style: 'destructive',
          onPress: async () => {
            setActionLoading(recipeId);
            try {
              await deleteRecipe(recipeId);
              Alert.alert('สำเร็จ', 'ลบสูตรอาหารเรียบร้อยแล้ว');
            } catch (err: any) {
              Alert.alert('เกิดข้อผิดพลาด', err.message || 'ไม่สามารถทำรายการได้');
            } finally {
              setActionLoading(null);
            }
          }
        }
      ]
    );
  };

  // --- RENDER ADMIN DASHBOARD ---
  if (isAdmin) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScrollView 
          contentContainerStyle={{ paddingTop: Platform.OS === 'ios' ? 60 : 40, paddingBottom: 40 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.tint]} />
          }
          keyboardShouldPersistTaps="handled"
        >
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
          <View style={[styles.tabContainer, { borderColor: colors.border, marginHorizontal: 20, marginBottom: 20 }]}>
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
              style={[styles.tabBtn, adminTab === 'recipes' && [styles.tabActiveBtn, { backgroundColor: colors.tint }]]}
              onPress={() => setAdminTab('recipes')}
            >
              <Ionicons name="restaurant" size={16} color={adminTab === 'recipes' ? '#FFF' : colors.text} />
              <Text style={[styles.tabBtnText, { color: adminTab === 'recipes' ? '#FFF' : colors.text }]}>สูตรอาหาร</Text>
            </Pressable>
          </View>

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

          {/* --- TAB CONTENT 3: RECIPES MANAGEMENT --- */}
          {adminTab === 'recipes' && (
            <View style={{ gap: 12 }}>
              {/* Search & Filters */}
              <View style={[styles.adminSearchContainer]}>
                <TextInput
                  style={[styles.adminSearchInput, { color: colors.text, borderColor: colors.border }]}
                  placeholder="🔍 ค้นหาด้วยชื่อสูตรหรือวัตถุดิบ..."
                  placeholderTextColor={colors.textMuted}
                  value={recipeSearch}
                  onChangeText={setRecipeSearch}
                />
                
                <View style={styles.filterSortRow}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChips}>
                    {(['all', 'active', 'disabled', 'global', 'personal'] as const).map((filterOpt) => {
                      const label = filterOpt === 'all' ? 'ทั้งหมด' : 
                                    filterOpt === 'active' ? 'เปิดอยู่' : 
                                    filterOpt === 'disabled' ? 'ปิดอยู่' : 
                                    filterOpt === 'global' ? 'ส่วนกลาง' : 'ส่วนตัว';
                      const isActive = recipeFilter === filterOpt;
                      return (
                        <Pressable
                          key={filterOpt}
                          onPress={() => setRecipeFilter(filterOpt)}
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
                  
                  <Pressable
                    onPress={() => {
                      setRecipeSort(prev => prev === 'latest' ? 'title-asc' : prev === 'title-asc' ? 'title-desc' : 'latest');
                    }}
                    style={styles.sortSelectWrapper}
                  >
                    <Ionicons name="swap-vertical" size={14} color={colors.tint} />
                    <Text style={[styles.sortText, { color: colors.text }]}>
                      เรียง: {recipeSort === 'latest' ? 'ล่าสุด' : recipeSort === 'title-asc' ? 'ก-ฮ' : 'ฮ-ก'}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* Recipes List */}
              <View style={styles.adminListContainer}>
                {processedAdminRecipes.length === 0 ? (
                  <Text style={[styles.emptyListText, { color: colors.textMuted }]}>ไม่พบสูตรอาหารในเงื่อนไขการค้นหา</Text>
                ) : (
                  processedAdminRecipes.map((item) => (
                    <View key={item.id} style={[styles.adminListItem, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Text style={[styles.listItemTitle, { color: colors.text, maxWidth: '65%' }]} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <View style={[styles.statusBadge, { backgroundColor: item.is_global ? colors.tint : '#8FADB0' }]}>
                            <Text style={styles.statusBadgeText}>{item.is_global ? 'ส่วนกลาง' : 'ส่วนตัว'}</Text>
                          </View>
                          {!item.is_active && (
                            <View style={[styles.statusBadge, { backgroundColor: '#888888' }]}>
                              <Text style={styles.statusBadgeText}>ปิดอยู่</Text>
                            </View>
                          )}
                        </View>
                        <Text style={[styles.listItemSub, { color: colors.textMuted }]}>
                          ระดับ: {item.difficulty} | เวลา: {item.prep_time}
                        </Text>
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
                                { backgroundColor: item.is_active ? colors.status.fresh : colors.textMuted }
                              ]}
                              onPress={() => handleToggleRecipe(item.id, item.title, item.is_active)}
                            >
                              <Ionicons name={item.is_active ? 'eye-outline' : 'eye-off-outline'} size={14} color="#FFF" />
                              <Text style={styles.actionBtnText}>{item.is_active ? 'เปิดอยู่' : 'ปิดอยู่'}</Text>
                            </Pressable>

                            <Pressable
                              style={[styles.actionBtn, { backgroundColor: colors.notification }]}
                              onPress={() => handleDeleteRecipe(item.id, item.title)}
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
        </ScrollView>
      </View>
    );
  }

  // --- RENDER STANDARD USER INVENTORY ---
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
        {/* Custom Premium Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.dateText, { color: colors.textMuted }]}>
              {getThaiDateString()} {user ? `• สวัสดี, ${user.name} 👋` : '• ผู้เยี่ยมชม ☁️'}
            </Text>
            <Text style={[styles.logoText, { color: colors.text }]}>FridgeMate 🥦</Text>
          </View>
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

        {/* Expiration Alerts Banner */}
        <ExpiryAlertBanner items={expiringSoonItems} colors={colors} />

        {/* Quick Add Form Component */}
        <QuickAddCard onAdd={addIngredient} colors={colors} />

        {/* Search Bar Component */}
        <SearchBar value={searchQuery} onChangeText={setSearchQuery} colors={colors} />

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
              <Text style={{ fontSize: 48, marginBottom: 12 }}>🧺</Text>
              <Text style={[styles.emptyText, { color: colors.text }]}>ไม่พบวัตถุดิบในตู้นี้</Text>
              <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: 4, textAlign: 'center' }}>
                พิมพ์เพิ่มวัตถุดิบด่วนด้านบน หรือเปิดสแกน QR ได้เลย
              </Text>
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
        <View style={{ height: 40 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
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
});

