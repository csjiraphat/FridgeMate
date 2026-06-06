import { StyleSheet, Text, View, Pressable, useColorScheme, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Colors } from '@/constants/Colors';
import { Ionicons } from '@expo/vector-icons';
import { useFridge } from '@/store/FridgeStore';

export default function ItemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { ingredients, deleteIngredient, isLoading } = useFridge();
  
  const colorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = Colors[colorScheme];

  const item = id ? ingredients.find(ing => ing.id === id) : null;

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={colors.tint} />
      </View>
    );
  }

  if (!item) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
        <Ionicons name="basket-outline" size={48} color={colors.textMuted} />
        <Text style={{ color: colors.text, fontSize: 16, marginTop: 12, fontWeight: 'bold' }}>ไม่พบวัตถุดิบชิ้นนี้ในตู้เย็น</Text>
        <Pressable style={[styles.backButton, { backgroundColor: colors.text, marginTop: 16 }]} onPress={() => router.back()}>
          <Text style={{ color: '#FFF', fontWeight: 'bold', fontSize: 13 }}>ย้อนกลับ</Text>
        </Pressable>
      </View>
    );
  }

  // Get freshness color code
  let statusColor = colors.status.fresh;
  if (item.days_left !== undefined) {
    if (item.days_left <= 0) statusColor = colors.status.expired;
    else if (item.days_left <= 3) statusColor = colors.status.expiringSoon;
  }

  const handleDelete = async () => {
    try {
      await deleteIngredient(item.id);
      router.back();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]}>{item.name}</Text>
            <Text style={[styles.category, { color: colors.textMuted }]}>
              หมวดหมู่: {item.category}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusColor + '18' }]}>
            <Text style={[styles.statusText, { color: statusColor }]}>
              {item.days_left === undefined || item.days_left < 0
                ? 'EXPIRED'
                : item.days_left === 0
                ? 'TODAY'
                : `${item.days_left}d LEFT`}
            </Text>
          </View>
        </View>

        <View style={styles.detailsList}>
          <View style={[styles.detailRow, { borderBottomColor: colors.border }]}>
            <Text style={[styles.detailLabel, { color: colors.textMuted }]}>ปริมาณ</Text>
            <Text style={[styles.detailValue, { color: colors.text }]}>
              {item.quantity} {item.unit}
            </Text>
          </View>
          <View style={[styles.detailRow, { borderBottomColor: colors.border }]}>
            <Text style={[styles.detailLabel, { color: colors.textMuted }]}>วันที่หมดอายุ</Text>
            <Text style={[styles.detailValue, { color: colors.text }]}>
              {item.expiry_date.split('T')[0]}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: colors.textMuted }]}>วันที่บันทึก</Text>
            <Text style={[styles.detailValue, { color: colors.text }]}>
              {item.added_at.split('T')[0]}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.actionSection}>
        <Pressable style={[styles.consumeButton, { backgroundColor: colors.tint }]} onPress={handleDelete}>
          <Ionicons name="restaurant-outline" size={20} color="#fff" />
          <Text style={styles.consumeButtonText}>นำวัตถุดิบออก (ทำอาหาร/กินแล้ว)</Text>
        </Pressable>

        <Pressable style={[styles.deleteButton, { borderColor: colors.status.expired }]} onPress={handleDelete}>
          <Ionicons name="trash-outline" size={20} color={colors.status.expired} />
          <Text style={[styles.deleteButtonText, { color: colors.status.expired }]}>ทิ้งวัตถุดิบ (หมดอายุ/เน่าเสีย)</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    gap: 20,
  },
  backButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  card: {
    borderWidth: 1.5,
    borderTopLeftRadius: 24,
    borderBottomRightRadius: 24,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 4,
    padding: 24,
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.03,
    shadowRadius: 12,
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    letterSpacing: -0.5,
  },
  category: {
    fontSize: 13,
    marginTop: 4,
    fontWeight: '600',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  detailsList: {
    marginTop: 10,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1.5,
  },
  detailLabel: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  actionSection: {
    gap: 12,
    marginTop: 'auto',
  },
  consumeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: 16,
    gap: 8,
    shadowColor: '#C6A880',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 2,
  },
  consumeButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: 'bold',
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: 16,
    borderWidth: 1.5,
    gap: 8,
  },
  deleteButtonText: {
    fontSize: 15,
    fontWeight: 'bold',
  },
});
