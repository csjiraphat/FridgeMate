import React, { useState, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TextInput,
  Pressable,
  FlatList,
  ActivityIndicator,
  useColorScheme,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useFridge } from '@/store/FridgeStore';
import { Colors } from '@/constants/Colors';
import { Ionicons } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';

// Category mapping helper for Thai labels
const CATEGORY_MAP: Record<string, { label: string; icon: string }> = {
  All: { label: 'ทั้งหมด', icon: 'grid-outline' },
  Dairy: { label: 'นม/เนย', icon: 'egg-outline' },
  Meat: { label: 'เนื้อสัตว์', icon: 'git-commit-outline' },
  Seafood: { label: 'อาหารทะเล', icon: 'boat-outline' },
  Fruits: { label: 'ผลไม้', icon: 'nutrition-outline' },
  Vegetables: { label: 'ผักสด', icon: 'leaf-outline' },
  Frozen: { label: 'แช่แข็ง', icon: 'snow-outline' },
  Pantry: { label: 'แห้ง/เครื่องปรุง', icon: 'archive-outline' },
};

// Common ingredients database for smart suggestions and auto-categorization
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

export default function InventoryScreen() {
  const { ingredients, isLoading, addIngredient, updateIngredient, deleteIngredient, user } = useFridge();
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // Quick Add State
  const [quickName, setQuickName] = useState('');
  const [quickQty, setQuickQty] = useState('1');
  const [quickUnit, setQuickUnit] = useState('ชิ้น');
  const [expiryDaysPreset, setExpiryDaysPreset] = useState(5); // Default +5 days

  // Inline editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editExpiryDate, setEditExpiryDate] = useState('');

  // 1. Filtered ingredients
  const filteredIngredients = useMemo(() => {
    return ingredients.filter((item) => {
      const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [ingredients, searchQuery, selectedCategory]);

  // 2. Expiration alert items (days_left <= 3)
  const expiringSoonItems = useMemo(() => {
    return ingredients.filter((item) => (item.days_left !== undefined && item.days_left <= 3));
  }, [ingredients]);

  // 3. Smart Suggestions filter based on input
  const suggestions = useMemo(() => {
    if (!quickName.trim()) return [];
    return INGREDIENTS_SUGGESTIONS.filter((s) =>
      s.name.includes(quickName) && s.name !== quickName
    ).slice(0, 4);
  }, [quickName]);

  // Auto-category and unit picker on typing
  const handleNameChange = (text: string) => {
    setQuickName(text);
    // Find if there is an exact or prefix match to auto-fill category and unit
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

  const handleQuickAddSubmit = async () => {
    if (!quickName.trim()) return;

    // Detect category based on name
    let category = 'Pantry'; // Default
    const lowercaseName = quickName.toLowerCase();

    // Auto-categorize mapping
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

    // Double check with suggestion db
    const matchedSuggestion = INGREDIENTS_SUGGESTIONS.find(s => s.name === quickName);
    if (matchedSuggestion) {
      category = matchedSuggestion.category;
    }

    // Calculate expiry date
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + expiryDaysPreset);
    const expiryDateString = expiryDate.toISOString().split('T')[0];

    try {
      await addIngredient({
        name: quickName,
        category,
        quantity: parseFloat(quickQty) || 1,
        unit: quickUnit,
        expiryDate: expiryDateString,
      });

      // Reset Form
      setQuickName('');
      setQuickQty('1');
      setQuickUnit('ชิ้น');
      setExpiryDaysPreset(5);
    } catch (e) {
      console.error(e);
    }
  };

  // Inline editing handlers
  const startEditing = (item: typeof ingredients[0]) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditQty(item.quantity.toString());
    setEditUnit(item.unit);
    setEditCategory(item.category);
    setEditExpiryDate(item.expiry_date.split('T')[0]);
  };

  const saveEditing = async (id: string) => {
    if (!editName.trim()) return;
    try {
      await updateIngredient(id, {
        name: editName,
        category: editCategory,
        quantity: parseFloat(editQty) || 1,
        unit: editUnit,
        expiryDate: editExpiryDate,
      });
      setEditingId(null);
    } catch (e) {
      console.error(e);
    }
  };

  const handleConsumeOne = async (item: typeof ingredients[0]) => {
    if (item.quantity > 1) {
      // Decrement quantity by 1
      try {
        await updateIngredient(item.id, {
          name: item.name,
          category: item.category,
          quantity: item.quantity - 1,
          unit: item.unit,
          expiryDate: item.expiry_date.split('T')[0],
        });
      } catch (e) {
        console.error(e);
      }
    } else {
      // Delete if only 1 remaining
      try {
        await deleteIngredient(item.id);
      } catch (e) {
        console.error(e);
      }
    }
  };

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

        {/* Expiration Alerts (Terracotta Banner) */}
        {expiringSoonItems.length > 0 && (
          <View style={[styles.alertBanner, { backgroundColor: colors.notification }]}>
            <View style={styles.alertHeader}>
              <Ionicons name="warning-outline" size={20} color="#FFF" />
              <Text style={styles.alertHeaderText}>ของใกล้หมดอายุ ({expiringSoonItems.length} รายการ)</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.alertList}>
              {expiringSoonItems.map((item) => (
                <View key={item.id} style={styles.alertChip}>
                  <Text style={styles.alertChipText}>
                    {item.name} ({item.days_left === 0 ? 'หมดวันนี้' : item.days_left === undefined || item.days_left < 0 ? 'หมดอายุแล้ว' : `อีก ${item.days_left} วัน`})
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Quick Add Bar */}
        <View style={[styles.quickAddCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>เพิ่มของด่วน (จากตลาดสด)</Text>
          
          <View style={styles.quickAddRow}>
            <TextInput
              style={[styles.quickInput, { color: colors.text, borderColor: colors.border }]}
              placeholder="เช่น ผักบุ้ง, อกไก่"
              placeholderTextColor={colors.textMuted}
              value={quickName}
              onChangeText={handleNameChange}
            />
            
            <TextInput
              style={[styles.qtyInput, { color: colors.text, borderColor: colors.border }]}
              placeholder="1"
              keyboardType="numeric"
              value={quickQty}
              onChangeText={setQuickQty}
            />

            <TextInput
              style={[styles.unitInput, { color: colors.text, borderColor: colors.border }]}
              placeholder="ชิ้น/กิโล"
              value={quickUnit}
              onChangeText={setQuickUnit}
            />
          </View>

          {/* Smart Suggestions */}
          {suggestions.length > 0 && (
            <View style={styles.suggestionsContainer}>
              <Text style={[styles.suggestionLabel, { color: colors.textMuted }]}>คุณหมายถึง: </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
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
            { [3, 5, 7, 14].map((days) => (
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
              onPress={handleQuickAddSubmit}
              disabled={!quickName.trim()}
            >
              <Ionicons name="add-circle" size={18} color="#FFF" />
              <Text style={styles.quickAddBtnText}>เพิ่ม</Text>
            </Pressable>
          </View>
        </View>

        {/* Search Bar */}
        <View style={styles.searchSection}>
          <View style={[styles.searchContainer, { borderColor: colors.textMuted }]}>
            <Ionicons name="search" size={20} color={colors.textMuted} style={{ marginRight: 8 }} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder="ค้นหาวัตถุดิบ..."
              placeholderTextColor={colors.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </Pressable>
            )}
          </View>
        </View>

        {/* Categories Selector */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesList}
        >
          {Object.entries(CATEGORY_MAP).map(([key, value]) => {
            const isSelected = selectedCategory === key;
            return (
              <Pressable
                key={key}
                onPress={() => setSelectedCategory(key)}
                style={[
                  styles.categoryChip,
                  {
                    backgroundColor: isSelected ? colors.tint : colors.cardBackground,
                    borderColor: isSelected ? colors.tint : colors.border
                  }
                ]}
              >
                <Ionicons name={value.icon as any} size={16} color={isSelected ? '#FFF' : colors.text} />
                <Text style={[styles.categoryChipText, { color: isSelected ? '#FFF' : colors.text }]}>
                  {value.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Inventory List */}
        <View style={styles.listSection}>
          {isLoading ? (
            <ActivityIndicator size="large" color={colors.tint} style={{ marginTop: 20 }} />
          ) : filteredIngredients.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={{ fontSize: 48, marginBottom: 12 }}>🧺</Text>
              <Text style={[styles.emptyText, { color: colors.text }]}>ไม่พบวัตถุดิบในตู้นี้</Text>
              <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: 4 }}>
                พิมพ์เพิ่มวัตถุดิบด่วนด้านบน หรือเปิดสแกน QR ได้เลย
              </Text>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {filteredIngredients.map((item) => {
                const isEditing = editingId === item.id;
                
                // Get freshness color code
                let statusColor = colors.status.fresh;
                if (item.days_left !== undefined) {
                  if (item.days_left <= 0) statusColor = colors.status.expired;
                  else if (item.days_left <= 3) statusColor = colors.status.expiringSoon;
                }

                return (
                  <View
                    key={item.id}
                    style={[
                      styles.itemCard,
                      {
                        backgroundColor: colors.cardBackground,
                        borderColor: isEditing ? colors.tint : colors.border,
                      }
                    ]}
                  >
                    {isEditing ? (
                      // Inline Editing Form
                      <View style={styles.editFormContainer}>
                        <View style={styles.editFormRow}>
                          <TextInput
                            style={[styles.editInput, { flex: 2, color: colors.text, borderColor: colors.border }]}
                            value={editName}
                            onChangeText={setEditName}
                          />
                          <TextInput
                            style={[styles.editInput, { flex: 0.8, color: colors.text, borderColor: colors.border }]}
                            keyboardType="numeric"
                            value={editQty}
                            onChangeText={setEditQty}
                          />
                          <TextInput
                            style={[styles.editInput, { flex: 1, color: colors.text, borderColor: colors.border }]}
                            value={editUnit}
                            onChangeText={setEditUnit}
                          />
                        </View>
                        
                        <View style={styles.editFormRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.editLabel}>หมดอายุวันที่:</Text>
                            <TextInput
                              style={[styles.editInput, { color: colors.text, borderColor: colors.border }]}
                              placeholder="YYYY-MM-DD"
                              value={editExpiryDate}
                              onChangeText={setEditExpiryDate}
                            />
                          </View>
                        </View>

                        <View style={styles.editActionRow}>
                          <Pressable
                            style={[styles.editBtn, { borderColor: colors.border }]}
                            onPress={() => setEditingId(null)}
                          >
                            <Text style={[styles.editBtnText, { color: colors.text }]}>ยกเลิก</Text>
                          </Pressable>
                          <Pressable
                            style={[styles.editBtn, { backgroundColor: colors.tint, borderColor: colors.tint }]}
                            onPress={() => saveEditing(item.id)}
                          >
                            <Text style={[styles.editBtnText, { color: '#FFF' }]}>บันทึก</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      // Standard Card Display (Bespoke Hand-Crafted Layout)
                      <View style={styles.cardContent}>
                        <View style={styles.cardInfo}>
                          <View style={styles.titleRow}>
                            <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={1}>
                              {item.name}
                            </Text>
                            <Pressable onPress={() => startEditing(item)} style={{ padding: 4 }}>
                              <Ionicons name="pencil" size={14} color={colors.textMuted} />
                            </Pressable>
                          </View>
                          <Text style={[styles.itemCategory, { color: colors.textMuted }]}>
                            {CATEGORY_MAP[item.category]?.label || item.category}
                          </Text>
                          
                          <View style={[styles.freshnessBadge, { backgroundColor: statusColor + '18' }]}>
                            <View style={[styles.badgeDot, { backgroundColor: statusColor }]} />
                            <Text style={[styles.freshnessText, { color: statusColor }]}>
                              {item.days_left === undefined || item.days_left < 0
                                ? 'หมดอายุแล้ว'
                                : item.days_left === 0
                                ? 'หมดอายุวันนี้'
                                : `อีก ${item.days_left} วันหมดอายุ`}
                            </Text>
                          </View>
                        </View>

                        {/* Quantity controls & Quick consume button */}
                        <View style={styles.cardActions}>
                          <View style={[styles.qtyBadge, { backgroundColor: colors.border }]}>
                            <Text style={[styles.qtyText, { color: colors.text }]}>
                              {item.quantity} {item.unit}
                            </Text>
                          </View>

                          <Pressable
                            style={[styles.consumeBtn, { backgroundColor: colors.notification }]}
                            onPress={() => handleConsumeOne(item)}
                          >
                            <Ionicons name="restaurant" size={14} color="#FFF" />
                            <Text style={styles.consumeBtnText}>กิน</Text>
                          </Pressable>
                        </View>
                      </View>
                    )}
                  </View>
                );
              })}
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
  alertBanner: {
    marginHorizontal: 20,
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    shadowColor: '#E07A5F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  alertHeaderText: {
    color: '#FFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
  alertList: {
    flexDirection: 'row',
    gap: 8,
  },
  alertChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  alertChipText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '600',
  },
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
    backgroundColor: '#FFF',
  },
  qtyInput: {
    flex: 0.5,
    height: 40,
    borderWidth: 1,
    borderRadius: 10,
    textAlign: 'center',
    fontSize: 13,
    backgroundColor: '#FFF',
  },
  unitInput: {
    flex: 0.8,
    height: 40,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    textAlign: 'center',
    fontSize: 13,
    backgroundColor: '#FFF',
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
  searchSection: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    backgroundColor: '#FFF',
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontSize: 14,
  },
  categoriesList: {
    paddingHorizontal: 20,
    gap: 8,
    marginBottom: 16,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  categoryChipText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  listSection: {
    paddingHorizontal: 20,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  itemCard: {
    borderWidth: 1.5,
    // Asymmetric organic premium borders!
    borderTopLeftRadius: 20,
    borderBottomRightRadius: 20,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 4,
    padding: 14,
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 8,
    elevation: 1,
  },
  cardContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardInfo: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  itemName: {
    fontSize: 16,
    fontWeight: 'bold',
    letterSpacing: -0.2,
    maxWidth: '85%',
  },
  itemCategory: {
    fontSize: 11,
    fontWeight: '500',
  },
  freshnessBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginTop: 2,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  freshnessText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  cardActions: {
    alignItems: 'flex-end',
    gap: 8,
  },
  qtyBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  qtyText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  consumeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  consumeBtnText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  editFormContainer: {
    gap: 8,
  },
  editFormRow: {
    flexDirection: 'row',
    gap: 8,
  },
  editInput: {
    height: 38,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 13,
    backgroundColor: '#FFF',
  },
  editLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#9ca3af',
    marginBottom: 2,
  },
  editActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
  editBtn: {
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  editBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
});
