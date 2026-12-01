import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Alert,
  useColorScheme,
  Platform,
} from 'react-native';
import { useFridge } from '@/store/FridgeStore';
import { Colors } from '@/constants/Colors';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { RecipeDetailsModal } from '@/components/fridge/RecipeDetailsModal';
import { CustomAlertModal } from '@/components/common/CustomAlertModal';
import { AuthWarningModal } from '@/components/common/AuthWarningModal';
import { api, Recipe } from '@/services/api';

type TabType = 'expiring' | 'history' | 'recipes';

export default function ExpiryCenterScreen() {
  const router = useRouter();
  const {
    ingredients,
    expiredIngredients,
    deleteIngredientWithAction,
    deleteExpiredIngredient,
    clearAllExpiredIngredients,
    user,
    refreshData
  } = useFridge();

  const colorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = Colors[colorScheme];

  // Active Tab
  const [activeTab, setActiveTab] = useState<TabType>('expiring');

  // Recipes state
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [recipesLoading, setRecipesLoading] = useState(false);
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);

  // AI Generation state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiProgressMsg, setAiProgressMsg] = useState('กำลังเตรียมการ...');
  const [authModalVisible, setAuthModalVisible] = useState(false);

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

  const showAlert = (config: {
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
  };

  const closeAlert = () => {
    setAlertConfig((prev) => ({ ...prev, visible: false }));
  };

  // Memoized: Expiring soon or already expired in fridge (days_left <= 3)
  const expiringSoonItems = useMemo(() => {
    return ingredients.filter(
      (item) => item.days_left !== undefined && item.days_left <= 3
    );
  }, [ingredients]);

  // Load recommended recipes
  const loadRecommendations = async () => {
    setRecipesLoading(true);
    const activeUserId = user ? user.id : 'guest';
    try {
      const recs = await api.getQuickRecommendRecipes(activeUserId);
      setRecipes(recs);
    } catch (e) {
      console.warn('[ExpiryCenter] Failed to load recipes:', e);
    } finally {
      setRecipesLoading(false);
    }
  };

  // Fetch recipes when switching to recipes tab
  useEffect(() => {
    if (activeTab === 'recipes') {
      loadRecommendations();
    }
  }, [activeTab, ingredients]);

  // AI loading message cycle
  useEffect(() => {
    if (!aiLoading) return;

    const messages = [
      'กำลังรวมรวบวัตถุดิบก้นตู้ที่กำลังหมดอายุ...',
      'กำลังคิดค้นเมนูที่ปลอดภัยและทำตามได้จริง...',
      'กำลังผสมสูตรเครื่องปรุงแบบไทยโบราณ...',
      'กำลังชิมรสชาติในห้องแล็บ AI...',
      'กำลังจัดเตรียมจานเสิร์ฟและขั้นตอนการปรุง...',
    ];

    let index = 0;
    setAiProgressMsg(messages[0]);

    const interval = setInterval(() => {
      index = (index + 1) % messages.length;
      setAiProgressMsg(messages[index]);
    }, 2000);

    return () => clearInterval(interval);
  }, [aiLoading]);

  // Handle Mark as Consumed
  const handleMarkConsumed = (id: string, name: string) => {
    showAlert({
      title: 'ทานเรียบร้อย? 🍽️',
      message: `คุณได้ทานวัตถุดิบ "${name}" หมดแล้วใช่หรือไม่?`,
      icon: 'checkmark-circle-outline',
      iconColor: colors.status.fresh,
      confirmText: 'ใช่, ทานแล้ว',
      cancelText: 'ยกเลิก',
      onConfirm: async () => {
        closeAlert();
        try {
          await deleteIngredientWithAction(id, 'consume');
          showAlert({
            title: 'สำเร็จ! 🎉',
            message: `ลบวัตถุดิบ "${name}" ออกจากตู้เย็นเรียบร้อยแล้ว`,
            icon: 'checkmark-circle-outline',
            iconColor: colors.status.fresh,
          });
        } catch (err: any) {
          showAlert({
            title: 'ข้อผิดพลาด ⚠️',
            message: err.message || 'ไม่สามารถลบวัตถุดิบได้',
            icon: 'alert-circle-outline',
            iconColor: colors.notification,
          });
        }
      },
    });
  };

  // Handle Mark as Discarded / Expired
  const handleMarkDiscarded = (id: string, name: string) => {
    showAlert({
      title: 'ทิ้งวัตถุดิบหมดอายุ? 🗑️',
      message: `วัตถุดิบ "${name}" เสียหรือหมดอายุและต้องการทิ้งใช่หรือไม่? ประวัติการเสียจะถูกบันทึกเพื่อประเมินรอบถัดไป`,
      icon: 'trash-outline',
      iconColor: colors.notification,
      confirmText: 'ทิ้งเลย',
      cancelText: 'ยกเลิก',
      confirmColor: colors.notification,
      onConfirm: async () => {
        closeAlert();
        try {
          await deleteIngredientWithAction(id, 'expired');
          showAlert({
            title: 'สำเร็จ! 🧺',
            message: `บันทึกประวัติการทิ้งวัตถุดิบ "${name}" เรียบร้อยแล้ว`,
            icon: 'trash-outline',
            iconColor: colors.notification,
          });
        } catch (err: any) {
          showAlert({
            title: 'ข้อผิดพลาด ⚠️',
            message: err.message || 'ไม่สามารถบันทึกประวัติได้',
            icon: 'alert-circle-outline',
            iconColor: colors.notification,
          });
        }
      },
    });
  };

  // Clear single history item
  const handleClearSingleHistory = (id: string, name: string) => {
    showAlert({
      title: 'ลบรายการประวัติ 🗑️',
      message: `คุณต้องการลบรายการประวัติการทิ้ง "${name}" ออกจากคลังใช่หรือไม่?`,
      icon: 'close-circle-outline',
      iconColor: colors.notification,
      confirmText: 'ลบประวัติ',
      cancelText: 'ยกเลิก',
      confirmColor: colors.notification,
      onConfirm: async () => {
        closeAlert();
        try {
          await deleteExpiredIngredient(id);
        } catch (err: any) {
          showAlert({
            title: 'ข้อผิดพลาด ⚠️',
            message: err.message || 'ไม่สามารถลบรายการได้',
            icon: 'alert-circle-outline',
            iconColor: colors.notification,
          });
        }
      },
    });
  };

  // Clear all history
  const handleClearAllHistory = () => {
    showAlert({
      title: 'ล้างประวัติทั้งหมด? 🗑️',
      message: 'คุณต้องการล้างประวัติการทิ้งวัตถุดิบทั้งหมดอย่างถาวรใช่หรือไม่? ข้อมูลนี้ไม่สามารถกู้คืนได้',
      icon: 'warning-outline',
      iconColor: colors.notification,
      confirmText: 'ล้างทั้งหมด',
      cancelText: 'ยกเลิก',
      confirmColor: colors.notification,
      onConfirm: async () => {
        closeAlert();
        try {
          await clearAllExpiredIngredients();
          showAlert({
            title: 'สำเร็จ! 🎉',
            message: 'ล้างประวัติการทิ้งวัตถุดิบทั้งหมดเรียบร้อยแล้ว',
            icon: 'checkmark-circle-outline',
            iconColor: colors.status.fresh,
          });
        } catch (err: any) {
          showAlert({
            title: 'ข้อผิดพลาด ⚠️',
            message: err.message || 'ไม่สามารถทำรายการได้',
            icon: 'alert-circle-outline',
            iconColor: colors.notification,
          });
        }
      },
    });
  };

  // Trigger AI Quick Recipe generation
  const handleGenerateAI = () => {
    if (!user) {
      setAuthModalVisible(true);
      return;
    }

    if (expiringSoonItems.length === 0) {
      showAlert({
        title: 'ไม่มีวัตถุดิบใกล้หมดอายุ 🥦',
        message: 'ตู้เย็นของคุณไม่มีวัตถุดิบใกล้หมดอายุให้ AI แนะนำสูตรอาหารได้ในขณะนี้',
        icon: 'information-circle-outline',
        iconColor: colors.tint,
      });
      return;
    }

    const itemNames = expiringSoonItems.map(item => item.name);
    showAlert({
      title: 'ปรุงด่วนด้วย AI Chef 🤖',
      message: `AI จะสร้างสูตรอาหารพิเศษจากวัตถุดิบใกล้หมดอายุ ได้แก่: ${itemNames.join(', ')}`,
      icon: 'restaurant-outline',
      iconColor: colors.tint,
      confirmText: 'ลุยเลยเชฟ!',
      cancelText: 'ยกเลิก',
      onConfirm: async () => {
        closeAlert();
        setAiLoading(true);
        const activeUserId = user ? user.id : 'guest';
        try {
          const newRecipe = await api.generateAIQuickRecipe(activeUserId, itemNames);
          setAiLoading(false);
          
          // Refresh global store data and local recommendations list immediately
          await refreshData();
          await loadRecommendations();

          showAlert({
            title: 'ปรุงสำเร็จ! 🍽️✨',
            message: `AI ออกแบบเมนู "${newRecipe.title}" ให้คุณเรียบร้อย สูตรนี้ถูกบันทึกในตู้เย็นของคุณแล้ว!`,
            icon: 'checkmark-circle-outline',
            iconColor: colors.status.fresh,
            confirmText: 'ดูสูตรอาหาร',
            cancelText: 'ปิด',
            onConfirm: () => {
              closeAlert();
              setSelectedRecipe(newRecipe);
            },
          });
        } catch (err: any) {
          setAiLoading(false);
          showAlert({
            title: 'เกิดข้อผิดพลาด ⚠️',
            message: err.message || 'ไม่สามารถติดต่อ AI ในการประมวลผลเมนูได้ในขณะนี้',
            icon: 'alert-circle-outline',
            iconColor: colors.notification,
          });
        }
      }
    });
  };

  // Formatting date string helper
  const formatDateString = (isoString: string) => {
    try {
      const d = new Date(isoString);
      const months = [
        'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
        'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
      ];
      return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear() + 543}`;
    } catch (e) {
      return isoString;
    }
  };

  // Formatting time string helper for history logs
  const formatHistoryTime = (isoString: string) => {
    try {
      const d = new Date(isoString);
      const timeStr = d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', hour12: false });
      return `${formatDateString(isoString)} เวลา ${timeStr} น.`;
    } catch (e) {
      return isoString;
    }
  };

  // Get icon by category
  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'Dairy': return 'beer-outline';
      case 'Meat': return 'cut-outline';
      case 'Seafood': return 'fish-outline';
      case 'Fruits': return 'nutrition-outline';
      case 'Vegetables': return 'leaf-outline';
      case 'Frozen': return 'snow-outline';
      case 'Pantry': return 'rose-outline';
      default: return 'basket-outline';
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header Bar */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.text }]}>ศูนย์แจ้งเตือน & เมนูด่วน</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Tab Segment Controls */}
      <View style={[styles.tabsWrapper, { borderColor: colors.border, backgroundColor: colors.cardBackground }]}>
        <Pressable
          onPress={() => setActiveTab('expiring')}
          style={[styles.tabItem, activeTab === 'expiring' && [styles.tabActiveItem, { borderBottomColor: colors.tint }]]}
        >
          <Text style={[styles.tabText, { color: activeTab === 'expiring' ? colors.tint : colors.textMuted }]}>
            ของใกล้หมดอายุ
          </Text>
          {expiringSoonItems.length > 0 && (
            <View style={[styles.badge, { backgroundColor: colors.notification }]}>
              <Text style={styles.badgeText}>{expiringSoonItems.length}</Text>
            </View>
          )}
        </Pressable>

        <Pressable
          onPress={() => setActiveTab('history')}
          style={[styles.tabItem, activeTab === 'history' && [styles.tabActiveItem, { borderBottomColor: colors.tint }]]}
        >
          <Text style={[styles.tabText, { color: activeTab === 'history' ? colors.tint : colors.textMuted }]}>
            ประวัติการทิ้ง
          </Text>
          {expiredIngredients.length > 0 && (
            <View style={[styles.badge, { backgroundColor: colors.textMuted }]}>
              <Text style={styles.badgeText}>{expiredIngredients.length}</Text>
            </View>
          )}
        </Pressable>

        <Pressable
          onPress={() => setActiveTab('recipes')}
          style={[styles.tabItem, activeTab === 'recipes' && [styles.tabActiveItem, { borderBottomColor: colors.tint }]]}
        >
          <Text style={[styles.tabText, { color: activeTab === 'recipes' ? colors.tint : colors.textMuted }]}>
            เมนูด่วนกู้ชีพ
          </Text>
        </Pressable>
      </View>

      {/* Scrollable Content Container */}
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* --- TAB 1: EXPIRING SOON ITEMS --- */}
        {activeTab === 'expiring' && (
          <View style={styles.tabContent}>
            <View style={styles.infoBox}>
              <Ionicons name="information-circle-outline" size={20} color={colors.textMuted} />
              <Text style={[styles.infoText, { color: colors.textMuted }]}>
                รายการด้านล่างคือวัตถุดิบที่จะหมดอายุภายใน 3 วัน หรือหมดอายุแล้ว ควรรีบทานหรือเคลียร์ทิ้งเพื่อความสะอาด
              </Text>
            </View>

            {expiringSoonItems.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={{ fontSize: 64, marginBottom: 12 }}>🎉</Text>
                <Text style={[styles.emptyStateTitle, { color: colors.text }]}>เยี่ยมมาก! ไม่มีวัตถุดิบเสื่อมสภาพ</Text>
                <Text style={[styles.emptyStateSubtitle, { color: colors.textMuted }]}>
                  วัตถุดิบทั้งหมดในตู้เย็นของคุณยังอยู่ในสภาพดีเยี่ยม
                </Text>
              </View>
            ) : (
              <View style={styles.listContainer}>
                {expiringSoonItems.map((item) => {
                  const isExpired = item.days_left !== undefined && item.days_left < 0;
                  const isToday = item.days_left === 0;

                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.itemCard,
                        {
                          backgroundColor: colors.cardBackground,
                          borderColor: isExpired ? colors.notification : isToday ? colors.status.expiringSoon : colors.border
                        }
                      ]}
                    >
                      {/* Left: icon & details */}
                      <View style={{ flexDirection: 'row', gap: 12, flex: 1 }}>
                        <View
                          style={[
                            styles.categoryIconCircle,
                            { backgroundColor: isExpired ? colors.notification + '15' : colors.tint + '15' }
                          ]}
                        >
                          <Ionicons
                            name={getCategoryIcon(item.category)}
                            size={22}
                            color={isExpired ? colors.notification : colors.tint}
                          />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={1}>
                            {item.name}
                          </Text>
                          <Text style={[styles.itemSub, { color: colors.textMuted }]}>
                            จำนวน: {item.quantity} {item.unit} • หมดอายุ: {formatDateString(item.expiry_date)}
                          </Text>
                        </View>
                      </View>

                      {/* Right: Days remaining status */}
                      <View style={styles.rightInfo}>
                        <View
                          style={[
                            styles.daysBadge,
                            {
                              backgroundColor: isExpired
                                ? colors.notification
                                : isToday
                                  ? colors.status.expiringSoon
                                  : colors.status.fresh
                            }
                          ]}
                        >
                          <Text style={styles.daysBadgeText}>
                            {isExpired
                              ? `หมดอายุแล้ว ${Math.abs(item.days_left || 0)} วัน`
                              : isToday
                                ? 'หมดอายุวันนี้'
                                : `อีก ${item.days_left} วัน`}
                          </Text>
                        </View>

                        {/* Action buttons */}
                        <View style={styles.actionRow}>
                          <Pressable
                            onPress={() => handleMarkConsumed(item.id, item.name)}
                            style={[styles.actionBtn, { backgroundColor: colors.status.fresh }]}
                          >
                            <Ionicons name="checkmark-sharp" size={16} color="#FFF" />
                            <Text style={styles.actionBtnText}>ทานแล้ว</Text>
                          </Pressable>

                          <Pressable
                            onPress={() => handleMarkDiscarded(item.id, item.name)}
                            style={[styles.actionBtn, { backgroundColor: colors.notification }]}
                          >
                            <Ionicons name="trash" size={14} color="#FFF" />
                            <Text style={styles.actionBtnText}>ทิ้งเสีย</Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* --- TAB 2: EXPIRED HISTORY --- */}
        {activeTab === 'history' && (
          <View style={styles.tabContent}>
            {expiredIngredients.length > 0 && (
              <View style={styles.historyHeader}>
                <Text style={[styles.historyCountText, { color: colors.textMuted }]}>
                  ของที่สูญเสียทั้งหมด {expiredIngredients.length} รายการ
                </Text>
                <Pressable onPress={handleClearAllHistory} style={styles.clearAllBtn}>
                  <Ionicons name="trash-outline" size={14} color={colors.notification} />
                  <Text style={[styles.clearAllText, { color: colors.notification }]}>ล้างประวัติทั้งหมด</Text>
                </Pressable>
              </View>
            )}

            {expiredIngredients.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={{ fontSize: 64, marginBottom: 12 }}>🗑️</Text>
                <Text style={[styles.emptyStateTitle, { color: colors.text }]}>ประวัติยังว่างเปล่า</Text>
                <Text style={[styles.emptyStateSubtitle, { color: colors.textMuted }]}>
                  ยังไม่มีการทิ้งวัตถุดิบเลย รักษาระดับการทานของให้คุ้มค่าแบบนี้ต่อไปนะ!
                </Text>
              </View>
            ) : (
              <View style={styles.listContainer}>
                {expiredIngredients.map((item) => (
                  <View
                    key={item.id}
                    style={[styles.historyCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                  >
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={[styles.historyName, { color: colors.text }]}>{item.name}</Text>
                      <Text style={[styles.historySub, { color: colors.textMuted }]}>
                        ปริมาณ: {item.quantity} {item.unit} • ประเภท: {item.category}
                      </Text>
                      <Text style={{ fontSize: 10, color: colors.notification, fontWeight: '600' }}>
                        หมดอายุจริงเมื่อ: {formatDateString(item.expiry_date)}
                      </Text>
                      <Text style={{ fontSize: 9, color: colors.textMuted }}>
                        ทิ้งบันทึกเข้าระบบ: {formatHistoryTime(item.expired_at)}
                      </Text>
                    </View>

                    <Pressable
                      onPress={() => handleClearSingleHistory(item.id, item.name)}
                      style={[styles.historyDeleteBtn, { backgroundColor: colors.border }]}
                    >
                      <Ionicons name="close-circle-outline" size={20} color={colors.notification} />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* --- TAB 3: RECIPE RECOMMENDATIONS --- */}
        {activeTab === 'recipes' && (
          <View style={styles.tabContent}>
            {/* AI Generator Banner */}
            <View style={[styles.aiBanner, { backgroundColor: colors.tint + '12', borderColor: colors.tint }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.aiTitle, { color: colors.text }]}>ปรุงเมนูด่วนด้วย AI Chef 🤖</Text>
                <Text style={[styles.aiSubtitle, { color: colors.textMuted }]}>
                  ให้ AI วิเคราะห์วัตถุดิบก้นครัวที่กำลังจะหมดอายุของคุณ แล้วร่างสูตรอาหารไทยที่อร่อยและกินได้จริงให้ทันที!
                </Text>
                <Pressable
                  onPress={handleGenerateAI}
                  disabled={aiLoading}
                  style={[styles.aiSubmitBtn, { backgroundColor: colors.tint }]}
                >
                  {aiLoading ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <ActivityIndicator color="#FFF" size="small" />
                      <Text style={styles.aiSubmitBtnText}>กำลังสร้างสรรค์เมนู...</Text>
                    </View>
                  ) : (
                    <Text style={styles.aiSubmitBtnText}>ปรุงเมนูใหม่ด้วย AI</Text>
                  )}
                </Pressable>
              </View>
              <Text style={{ fontSize: 44, opacity: 0.9 }}>🍳</Text>
            </View>

            {/* AI Loading state */}
            {aiLoading && (
              <View style={[styles.aiLoaderContainer, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                <ActivityIndicator color={colors.tint} size="large" />
                <Text style={[styles.aiLoaderText, { color: colors.text }]}>เชฟ AI กำลังประมวลผลสูตรเด็ด...</Text>
                <Text style={[styles.aiLoaderSub, { color: colors.textMuted }]}>{aiProgressMsg}</Text>
              </View>
            )}

            {/* Recipes recommendations header */}
            <Text style={[styles.subSectionTitle, { color: colors.text, marginTop: 16 }]}>
              แนะนำเมนูที่มีวัตถุดิบใกล้หมดอายุของคุณ
            </Text>

            {recipesLoading ? (
              <ActivityIndicator color={colors.tint} size="large" style={{ marginTop: 20 }} />
            ) : recipes.length === 0 ? (
              <View style={[styles.noRecipesBox, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                <Ionicons name="restaurant-outline" size={40} color={colors.textMuted} />
                <Text style={[styles.noRecipesText, { color: colors.text }]}>ไม่มีสูตรที่ตรงกับของใกล้หมดอายุ</Text>
                <Text style={[styles.noRecipesSub, { color: colors.textMuted }]}>
                  ไม่มีวัตถุดิบใกล้หมดอายุหรือสูตรที่เข้าคู่กัน ลองกดปุ่ม AI Chef เพื่อให้คิดสูตรอาหารใหม่ได้เลย!
                </Text>
              </View>
            ) : (
              <View style={styles.listContainer}>
                {recipes.map((recipe) => (
                  <Pressable
                    key={recipe.id}
                    onPress={() => setSelectedRecipe(recipe)}
                    style={[styles.recipeCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                  >
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Text style={[styles.recipeTitleText, { color: colors.text }]} numberOfLines={1}>
                          {recipe.title}
                        </Text>
                        <View style={[styles.recipeDifficultyBadge, { backgroundColor: colors.tint + '18' }]}>
                          <Text style={[styles.recipeDifficultyText, { color: colors.tint }]}>{recipe.difficulty}</Text>
                        </View>
                      </View>

                      <Text style={[styles.recipeMetaText, { color: colors.textMuted }]}>
                        ⏱️ เวลาที่ใช้: {recipe.prep_time}
                      </Text>

                      {/* Saved Items Highlight */}
                      <View style={[styles.savedBadge, { backgroundColor: colors.status.fresh + '10', borderColor: colors.status.fresh + '20' }]}>
                        <Ionicons name="shield-checkmark" size={13} color={colors.status.fresh} />
                        <Text style={[styles.savedText, { color: colors.status.fresh }]}>
                          ช่วยเซฟวัตถุดิบใกล้หมดอายุได้: {(recipe as any).nearExpiryMatchCount || 1} รายการ!
                        </Text>
                      </View>

                      {/* Matching details */}
                      <View style={styles.recipeMatchRow}>
                        <View style={[styles.matchIndicator, { backgroundColor: colors.status.fresh }]}>
                          <Text style={styles.matchIndicatorText}>
                            เข้าคู่: {recipe.matchPercentage}%
                          </Text>
                        </View>
                        <Text style={[styles.recipeIngredientsSummary, { color: colors.textMuted }]} numberOfLines={1}>
                          มีวัตถุดิบ: {recipe.matchedIngredients?.join(', ')}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Reusable details modal */}
      <RecipeDetailsModal
        recipe={selectedRecipe}
        onClose={() => setSelectedRecipe(null)}
        colors={colors}
      />

      {/* Custom alert modal */}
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
      {/* Auth warning modal */}
      <AuthWarningModal
        visible={authModalVisible}
        onClose={() => setAuthModalVisible(false)}
        colors={colors}
      />
    </View>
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
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 54 : 36,
    paddingBottom: 12,
    borderBottomWidth: 1.5,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  tabsWrapper: {
    flexDirection: 'row',
    height: 52,
    borderBottomWidth: 1.5,
    paddingHorizontal: 8,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
    gap: 6,
  },
  tabActiveItem: {
    // borderBottomColor defined in JSX inline style with colors.tint
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    minWidth: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: 'bold',
  },
  scrollContent: {
    padding: 16,
  },
  tabContent: {
    gap: 16,
  },
  infoBox: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(143, 173, 176, 0.08)',
  },
  infoText: {
    fontSize: 11,
    flex: 1,
    lineHeight: 16,
    fontWeight: '500',
  },
  listContainer: {
    gap: 12,
  },
  itemCard: {
    borderWidth: 1.5,
    borderTopLeftRadius: 18,
    borderBottomRightRadius: 18,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 4,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 8,
    elevation: 2,
  },
  categoryIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemName: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  itemSub: {
    fontSize: 11,
    fontWeight: '500',
  },
  rightInfo: {
    alignItems: 'flex-end',
    gap: 10,
    minWidth: 120,
  },
  daysBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  daysBadgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 6,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 3,
  },
  actionBtnText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: 'bold',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 20,
  },
  emptyStateTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  emptyStateSubtitle: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyCountText: {
    fontSize: 12,
    fontWeight: '600',
  },
  clearAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  clearAllText: {
    fontSize: 11,
    fontWeight: '700',
  },
  historyCard: {
    borderWidth: 1.5,
    borderTopLeftRadius: 18,
    borderBottomRightRadius: 18,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 4,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  historyName: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  historySub: {
    fontSize: 11,
  },
  historyDeleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  aiBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 20,
    borderWidth: 1.5,
    gap: 12,
  },
  aiTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  aiSubtitle: {
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 12,
  },
  aiSubmitBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  aiSubmitBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  aiLoaderContainer: {
    padding: 20,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  aiLoaderText: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  aiLoaderSub: {
    fontSize: 11,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  subSectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  noRecipesBox: {
    padding: 30,
    borderRadius: 20,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  noRecipesText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  noRecipesSub: {
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
  },
  recipeCard: {
    borderWidth: 1.5,
    borderTopLeftRadius: 20,
    borderBottomRightRadius: 20,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 4,
    padding: 14,
    gap: 4,
  },
  recipeTitleText: {
    fontSize: 15,
    fontWeight: 'bold',
    maxWidth: '75%',
  },
  recipeDifficultyBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  recipeDifficultyText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  recipeMetaText: {
    fontSize: 11,
  },
  savedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    gap: 4,
    marginTop: 2,
    marginBottom: 4,
  },
  savedText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  recipeMatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  matchIndicator: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  matchIndicatorText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: 'bold',
  },
  recipeIngredientsSummary: {
    fontSize: 11,
    flex: 1,
  },
});
