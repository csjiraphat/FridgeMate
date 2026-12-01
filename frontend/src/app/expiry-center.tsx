import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { CustomAlertModal } from '@/components/common/CustomAlertModal';
import { Colors } from '@/constants/Colors';
import { useFridge } from '@/store/FridgeStore';
import { EXPIRY_ALERT_DAYS, formatIngredientDate, isQuickRecipeIngredient, needsExpiryAlert } from '@/utils/ingredientExpiry';

export default function ExpiryCenterScreen() {
  const router = useRouter();
  const { ingredients, deleteIngredientWithAction } = useFridge();
  const colors = Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const expiringSoonItems = useMemo(() => ingredients.filter(needsExpiryAlert), [ingredients]);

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
        <Pressable accessibilityLabel="ย้อนกลับ" onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.text }]}>ศูนย์แจ้งเตือน</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.tabContent}>
          <View style={styles.infoBox}>
            <Ionicons name="information-circle-outline" size={20} color={colors.textMuted} />
            <Text style={[styles.infoText, { color: colors.textMuted }]}>
              วัตถุดิบด้านล่างจะหมดอายุภายใน {EXPIRY_ALERT_DAYS} วัน หรือหมดอายุแล้ว เลือก «ทานแล้ว» หรือ «ทิ้งเสีย» เพื่ออัปเดตรายการในตู้เย็น
            </Text>
          </View>

          {expiringSoonItems.some(isQuickRecipeIngredient) && (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.dismissTo({ pathname: '/(tabs)/recipes', params: { section: 'quick' } })}
              style={[styles.quickRecipeLink, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
            >
              <Ionicons name="restaurant-outline" size={18} color={colors.tint} />
              <Text style={[styles.quickRecipeLinkText, { color: colors.text }]}>หาเมนูจากวัตถุดิบเหล่านี้</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </Pressable>
          )}

          {expiringSoonItems.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={{ fontSize: 64, marginBottom: 12 }}>🎉</Text>
              <Text style={[styles.emptyStateTitle, { color: colors.text }]}>ไม่มีวัตถุดิบใกล้หมดอายุ</Text>
              <Text style={[styles.emptyStateSubtitle, { color: colors.textMuted }]}>
                ไม่มีรายการที่ใกล้หมดอายุหรือหมดอายุแล้ว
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
                          จำนวน: {item.quantity} {item.unit} • หมดอายุ: {formatIngredientDate(item.expiry_date)}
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
      </ScrollView>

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
  quickRecipeLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderWidth: 1,
    borderRadius: 12,
  },
  quickRecipeLinkText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
});
