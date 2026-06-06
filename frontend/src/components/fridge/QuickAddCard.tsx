import React, { useState, useMemo } from 'react';
import { StyleSheet, View, Text, TextInput, Pressable, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ColorTheme } from '@/constants/Colors';

interface QuickAddCardProps {
  onAdd: (data: { name: string; category: string; quantity: number; unit: string; expiryDate: string }) => Promise<void>;
  colors: ColorTheme;
}

const INGREDIENTS_SUGGESTIONS = [
  { name: 'ผักบุ้ง', category: 'Vegetables', unit: 'กำ', expiryDays: 4 },
  { name: 'ผักกาดขาว', category: 'Vegetables', unit: 'หัว', expiryDays: 6 },
  { name: 'ผักชี', category: 'Vegetables', unit: 'ต้น', expiryDays: 5 },
  { name: 'ต้นหอม', category: 'Vegetables', unit: 'ต้น', expiryDays: 5 },
  { name: 'เนื้อหมูบด', category: 'Meat', unit: 'กรัม', expiryDays: 4 },
  { name: 'หมูสามชั้น', category: 'Meat', unit: 'กรัม', expiryDays: 4 },
  { name: 'เนื้อไก่', category: 'Meat', unit: 'กรัม', expiryDays: 5 },
  { name: 'ไข่ไก่', category: 'Dairy', unit: 'ฟอง', expiryDays: 14 },
  { name: 'นมสดพาสเจอร์ไรส์', category: 'Dairy', unit: 'ขวด', expiryDays: 7 },
  { name: 'แซลมอน', category: 'Seafood', unit: 'ชิ้น', expiryDays: 4 },
  { name: 'กุ้งสด', category: 'Seafood', unit: 'ตัว', expiryDays: 3 },
  { name: 'แอปเปิ้ล', category: 'Fruits', unit: 'ลูก', expiryDays: 14 },
  { name: 'เนยเค็ม', category: 'Dairy', unit: 'ก้อน', expiryDays: 30 },
  { name: 'เต้าหู้หลอด', category: 'Dairy', unit: 'หลอด', expiryDays: 7 },
  { name: 'แครอท', category: 'Vegetables', unit: 'หัว', expiryDays: 10 },
];

export const QuickAddCard: React.FC<QuickAddCardProps> = ({
  onAdd,
  colors,
}) => {
  const [quickName, setQuickName] = useState('');
  const [quickQty, setQuickQty] = useState('1');
  const [quickUnit, setQuickUnit] = useState('ชิ้น');
  const [expiryDaysPreset, setExpiryDaysPreset] = useState(5);

  const suggestions = useMemo(() => {
    if (!quickName.trim()) return [];
    return INGREDIENTS_SUGGESTIONS.filter((s) =>
      s.name.includes(quickName) && s.name !== quickName
    ).slice(0, 4);
  }, [quickName]);

  const handleNameChange = (text: string) => {
    setQuickName(text);
    const match = INGREDIENTS_SUGGESTIONS.find((s) => text.includes(s.name) || s.name.includes(text));
    if (match) {
      setQuickUnit(match.unit);
      setExpiryDaysPreset(match.expiryDays);
    }
  };

  const handleSelectSuggestion = (suggestion: typeof INGREDIENTS_SUGGESTIONS[0]) => {
    setQuickName(suggestion.name);
    setQuickUnit(suggestion.unit);
    setExpiryDaysPreset(suggestion.expiryDays);
  };

  const handleSubmit = async () => {
    if (!quickName.trim()) return;

    let category = 'Pantry';
    const lowercaseName = quickName.toLowerCase();

    if (lowercaseName.includes('ผัก') || lowercaseName.includes('กระเทียม') || lowercaseName.includes('พริก') || lowercaseName.includes('หอม') || lowercaseName.includes('มะเขือ') || lowercaseName.includes('กวางตุ้ง') || lowercaseName.includes('แครอท')) {
      category = 'Vegetables';
    } else if (lowercaseName.includes('หมู') || lowercaseName.includes('ไก่') || lowercaseName.includes('เนื้อ') || lowercaseName.includes('เป็ด')) {
      category = 'Meat';
    } else if (lowercaseName.includes('ปลา') || lowercaseName.includes('กุ้ง') || lowercaseName.includes('หอย') || lowercaseName.includes('ปู') || lowercaseName.includes('แซลมอน')) {
      category = 'Seafood';
    } else if (lowercaseName.includes('นม') || lowercaseName.includes('ไข่') || lowercaseName.includes('เนย') || lowercaseName.includes('ชีส') || lowercaseName.includes('เต้าหู้')) {
      category = 'Dairy';
    } else if (lowercaseName.includes('ส้ม') || lowercaseName.includes('แอปเปิ้ล') || lowercaseName.includes('กล้วย') || lowercaseName.includes('องุ่น') || lowercaseName.includes('ผลไม้')) {
      category = 'Fruits';
    } else if (lowercaseName.includes('แช่แข็ง') || lowercaseName.includes('ฟรอเซน') || lowercaseName.includes('เมกะ')) {
      category = 'Frozen';
    }

    const matchedSuggestion = INGREDIENTS_SUGGESTIONS.find(s => s.name === quickName);
    if (matchedSuggestion) {
      category = matchedSuggestion.category;
    }

    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + expiryDaysPreset);
    const expiryDateString = expiryDate.toISOString().split('T')[0];

    try {
      await onAdd({
        name: quickName,
        category,
        quantity: parseFloat(quickQty) || 1,
        unit: quickUnit,
        expiryDate: expiryDateString,
      });

      setQuickName('');
      setQuickQty('1');
      setQuickUnit('ชิ้น');
      setExpiryDaysPreset(5);
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <View style={[styles.quickAddCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>เพิ่มของด่วน (จากตลาดสด)</Text>
      
      <View style={styles.quickAddRow}>
        <TextInput
          style={[styles.quickInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
          placeholder="เช่น ผักบุ้ง, อกไก่"
          placeholderTextColor={colors.textMuted}
          value={quickName}
          onChangeText={handleNameChange}
        />
        
        <TextInput
          style={[styles.qtyInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
          placeholder="1"
          keyboardType="numeric"
          value={quickQty}
          onChangeText={setQuickQty}
        />

        <TextInput
          style={[styles.unitInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
          placeholder="ชิ้น/กิโล"
          value={quickUnit}
          onChangeText={setQuickUnit}
        />
      </View>

      {/* Smart Suggestions */}
      {suggestions.length > 0 && (
        <View style={styles.suggestionsContainer}>
          <Text style={[styles.suggestionLabel, { color: colors.textMuted }]}>คุณหมายถึง: </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.suggestionsList}>
            {suggestions.map((s) => (
              <Pressable
                key={s.name}
                style={[styles.suggestionPill, { backgroundColor: colors.border }]}
                onPress={() => handleSelectSuggestion(s)}
              >
                <Text style={[styles.suggestionPillText, { color: colors.text }]}>+{s.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Expiry Presets */}
      <View style={styles.presetsContainer}>
        <Text style={[styles.presetLabel, { color: colors.textMuted }]}>เก็บได้อีก: </Text>
        {[3, 5, 7, 14].map((days) => (
          <Pressable
            key={days}
            style={[
              styles.presetChip,
              {
                backgroundColor: expiryDaysPreset === days ? colors.tint : 'transparent',
                borderColor: expiryDaysPreset === days ? colors.tint : colors.border
              }
            ]}
            onPress={() => setExpiryDaysPreset(days)}
          >
            <Text style={{ fontSize: 12, color: expiryDaysPreset === days ? '#FFF' : colors.text, fontWeight: 'bold' }}>
              +{days} วัน
            </Text>
          </Pressable>
        ))}
        
        <Pressable
          style={[styles.quickAddBtn, { backgroundColor: quickName.trim() ? colors.text : colors.border }]}
          onPress={handleSubmit}
          disabled={!quickName.trim()}
        >
          <Ionicons name="add-circle" size={18} color="#FFF" />
          <Text style={styles.quickAddBtnText}>เพิ่ม</Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  quickAddCard: {
    marginHorizontal: 20,
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.03,
    shadowRadius: 12,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 10,
    letterSpacing: -0.2,
  },
  quickAddRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  quickInput: {
    flex: 2,
    height: 40,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  qtyInput: {
    flex: 0.5,
    height: 40,
    borderWidth: 1,
    borderRadius: 10,
    textAlign: 'center',
    fontSize: 13,
  },
  unitInput: {
    flex: 0.8,
    height: 40,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    textAlign: 'center',
    fontSize: 13,
  },
  suggestionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  suggestionLabel: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  suggestionsList: {
    gap: 6,
  },
  suggestionPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  suggestionPillText: {
    fontSize: 11,
    fontWeight: '500',
  },
  presetsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  presetLabel: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  quickAddBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  quickAddBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
});
