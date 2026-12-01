import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomAlertModal } from '@/components/common/CustomAlertModal';
import { Colors } from '@/constants/Colors';
import { useFridge } from '@/store/FridgeStore';
import { formatIngredientDate } from '@/utils/ingredientExpiry';

export default function DiscardHistoryScreen() {
  const { expiredIngredients, deleteExpiredIngredient, clearAllExpiredIngredients } = useFridge();
  const colors = Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];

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

  const formatHistoryTime = (value: string) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    const time = date.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', hour12: false });
    return formatIngredientDate(value) + ' เวลา ' + time + ' น.';
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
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
                      หมดอายุจริงเมื่อ: {formatIngredientDate(item.expiry_date)}
                    </Text>
                    <Text style={{ fontSize: 9, color: colors.textMuted }}>
                      บันทึกการทิ้งเมื่อ: {formatHistoryTime(item.expired_at)}
                    </Text>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                  accessibilityLabel={"ลบประวัติ " + item.name}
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
  scrollContent: {
    padding: 16,
  },
  tabContent: {
    gap: 16,
  },
  listContainer: {
    gap: 12,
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
});
