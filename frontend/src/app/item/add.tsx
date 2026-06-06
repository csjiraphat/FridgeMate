import { StyleSheet, Text, View, TextInput, Pressable, useColorScheme, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Colors } from '@/constants/Colors';
import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useFridge } from '@/store/FridgeStore';

const CATEGORIES = [
  { key: 'Dairy', label: 'นม/เนย' },
  { key: 'Meat', label: 'เนื้อสัตว์' },
  { key: 'Seafood', label: 'อาหารทะเล' },
  { key: 'Fruits', label: 'ผลไม้' },
  { key: 'Vegetables', label: 'ผักสด' },
  { key: 'Frozen', label: 'แช่แข็ง' },
  { key: 'Pantry', label: 'ของแห้ง' },
];

export default function AddItemScreen() {
  const router = useRouter();
  const { addIngredient } = useFridge();
  const colorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = Colors[colorScheme];

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Vegetables');
  const [qty, setQty] = useState('1');
  const [unit, setUnit] = useState('ชิ้น');
  const [expiryDays, setExpiryDays] = useState('7');

  const handleSave = async () => {
    if (!name.trim()) return;

    // Calculate expiry date
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + (parseInt(expiryDays) || 7));
    const expiryDateString = expiryDate.toISOString().split('T')[0];

    try {
      await addIngredient({
        name,
        category,
        quantity: parseFloat(qty) || 1,
        unit,
        expiryDate: expiryDateString,
      });
      router.back();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} contentContainerStyle={{ padding: 20 }}>
      <View style={[styles.formCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
        
        {/* Name input */}
        <View style={styles.formGroup}>
          <Text style={[styles.label, { color: colors.text }]}>ชื่อวัตถุดิบ</Text>
          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
            placeholder="เช่น นมสดเมจิ, ผักบุ้งจีน"
            placeholderTextColor={colors.textMuted}
            value={name}
            onChangeText={setName}
          />
        </View>

        {/* Quantity and Unit */}
        <View style={styles.formRow}>
          <View style={[styles.formGroup, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.text }]}>ปริมาณ</Text>
            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.border }]}
              keyboardType="numeric"
              placeholder="1"
              value={qty}
              onChangeText={setQty}
            />
          </View>
          <View style={[styles.formGroup, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.text }]}>หน่วยนับ</Text>
            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.border }]}
              placeholder="ขวด / กำ / ห่อ"
              value={unit}
              onChangeText={setUnit}
            />
          </View>
        </View>

        {/* Expiration Days */}
        <View style={styles.formGroup}>
          <Text style={[styles.label, { color: colors.text }]}>ระยะเวลาหมดอายุ (วัน)</Text>
          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
            keyboardType="numeric"
            placeholder="7"
            value={expiryDays}
            onChangeText={setExpiryDays}
          />
        </View>

        {/* Category Picker */}
        <View style={styles.formGroup}>
          <Text style={[styles.label, { color: colors.text }]}>หมวดหมู่</Text>
          <View style={styles.categoriesContainer}>
            {CATEGORIES.map((cat) => {
              const isSelected = category === cat.key;
              return (
                <Pressable
                  key={cat.key}
                  onPress={() => setCategory(cat.key)}
                  style={[
                    styles.categoryChip,
                    {
                      backgroundColor: isSelected ? colors.tint : 'transparent',
                      borderColor: isSelected ? colors.tint : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.categoryText, { color: isSelected ? '#fff' : colors.text }]}>
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Save Button */}
        <Pressable
          style={[styles.saveButton, { backgroundColor: name.trim() ? colors.tint : colors.border }]}
          onPress={handleSave}
          disabled={!name.trim()}
        >
          <Ionicons name="checkmark-circle-outline" size={22} color="#fff" />
          <Text style={[styles.saveButtonText, { color: name.trim() ? '#fff' : colors.textMuted }]}>
            บันทึกเข้าตู้เย็น
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  formCard: {
    borderWidth: 1.5,
    borderRadius: 24,
    padding: 20,
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.03,
    shadowRadius: 12,
    elevation: 2,
  },
  formGroup: {
    marginBottom: 16,
    gap: 6,
  },
  formRow: {
    flexDirection: 'row',
    gap: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  input: {
    height: 48,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 16,
    fontSize: 14,
    backgroundColor: '#FFF',
  },
  categoriesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  categoryText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: 16,
    gap: 8,
    marginTop: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  saveButtonText: {
    fontSize: 15,
    fontWeight: 'bold',
  },
});
