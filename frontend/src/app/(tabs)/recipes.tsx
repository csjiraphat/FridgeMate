import React, { useState, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Modal,
  TextInput,
  useColorScheme,
  Platform,
} from 'react-native';
import { useFridge } from '@/store/FridgeStore';
import { Colors } from '@/constants/Colors';
import { Ionicons } from '@expo/vector-icons';
import { Recipe } from '@/services/api';
import { useRouter } from 'expo-router';

export default function RecipesScreen() {
  const { recipes, isLoading, toggleFavorite, addCustomRecipe, user } = useFridge();
  const router = useRouter();
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  // Navigation state inside recipes screen
  const [activeSubTab, setActiveSubTab] = useState<'recommend' | 'favorite'>('recommend');

  // Detail Modal State
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);

  // Add Recipe Modal State
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newPrepTime, setNewPrepTime] = useState('15 นาที');
  const [newDifficulty, setNewDifficulty] = useState('ง่าย');
  
  // Custom recipe ingredients addition
  const [newIngredients, setNewIngredients] = useState<{ name: string; amount: string }[]>([
    { name: '', amount: '' }
  ]);
  const [newSteps, setNewSteps] = useState<string[]>(['']);

  // Filtered recipes
  const displayRecipes = useMemo(() => {
    if (activeSubTab === 'favorite') {
      return recipes.filter((r) => r.is_favorite);
    }
    return recipes; // Recommended tab shows all sorted by match percentage
  }, [recipes, activeSubTab]);

  const handleAddIngredientRow = () => {
    setNewIngredients([...newIngredients, { name: '', amount: '' }]);
  };

  const handleRemoveIngredientRow = (index: number) => {
    setNewIngredients(newIngredients.filter((_, i) => i !== index));
  };

  const handleIngredientChange = (index: number, field: 'name' | 'amount', value: string) => {
    const updated = [...newIngredients];
    updated[index][field] = value;
    setNewIngredients(updated);
  };

  const handleAddStepRow = () => {
    setNewSteps([...newSteps, '']);
  };

  const handleRemoveStepRow = (index: number) => {
    setNewSteps(newSteps.filter((_, i) => i !== index));
  };

  const handleStepChange = (index: number, value: string) => {
    const updated = [...newSteps];
    updated[index] = value;
    setNewSteps(updated);
  };

  const handleSaveRecipe = async () => {
    if (!newTitle.trim()) return;

    // Filter out empty rows
    const ingredientsToSave = newIngredients.filter(i => i.name.trim() !== '');
    const stepsToSave = newSteps.filter(s => s.trim() !== '');

    try {
      await addCustomRecipe({
        title: newTitle,
        prepTime: newPrepTime,
        difficulty: newDifficulty,
        instructions: stepsToSave,
        ingredients: ingredientsToSave
      });

      // Clear Form and Close
      setNewTitle('');
      setNewPrepTime('15 นาที');
      setNewDifficulty('ง่าย');
      setNewIngredients([{ name: '', amount: '' }]);
      setNewSteps(['']);
      setAddModalVisible(false);
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Sub tabs selector */}
      <View style={styles.subTabContainer}>
        <Pressable
          style={[
            styles.subTabButton,
            activeSubTab === 'recommend' && [styles.activeSubTab, { borderBottomColor: colors.tint }]
          ]}
          onPress={() => setActiveSubTab('recommend')}
        >
          <Text
            style={[
              styles.subTabText,
              { color: activeSubTab === 'recommend' ? colors.text : colors.textMuted }
            ]}
          >
            เมนูแนะนำตามตู้เย็น
          </Text>
        </Pressable>
        <Pressable
          style={[
            styles.subTabButton,
            activeSubTab === 'favorite' && [styles.activeSubTab, { borderBottomColor: colors.tint }]
          ]}
          onPress={() => setActiveSubTab('favorite')}
        >
          <Text
            style={[
              styles.subTabText,
              { color: activeSubTab === 'favorite' ? colors.text : colors.textMuted }
            ]}
          >
            เมนูโปรดของคุณ ⭐
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.listContainer}>
        {isLoading ? (
          <ActivityIndicator size="large" color={colors.tint} style={{ marginTop: 40 }} />
        ) : displayRecipes.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={{ fontSize: 48, marginBottom: 12 }}>🍳</Text>
            <Text style={[styles.emptyText, { color: colors.text }]}>
              {activeSubTab === 'favorite' ? 'ไม่มีรายการเมนูโปรด' : 'ไม่พบรายการสูตรอาหาร'}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: 4, textAlign: 'center' }}>
              {activeSubTab === 'favorite'
                ? 'กดรูปหัวใจบนการ์ดเมนูเพื่อบันทึกรายการโปรดของคุณ'
                : 'ลองเพิ่มวัตถุดิบในตู้เย็นมากขึ้นเพื่อให้สูตรแสดงผล'}
            </Text>
          </View>
        ) : (
          <View style={{ gap: 14 }}>
            {displayRecipes.map((recipe) => {
              const hasIngredients = recipe.ingredients && recipe.ingredients.length > 0;
              const isMatch100 = recipe.matchPercentage === 100;
              const isHighMatch = recipe.matchPercentage >= 50;

              // Color of the match badge
              let badgeColor = colors.status.expired; // low
              if (isMatch100) badgeColor = colors.tint; // 100% matched
              else if (isHighMatch) badgeColor = colors.status.fresh; // high matched

              return (
                <Pressable
                  key={recipe.id}
                  style={[styles.recipeCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                  onPress={() => setSelectedRecipe(recipe)}
                >
                  <View style={styles.cardHeader}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                        <Text style={[styles.recipeTitle, { color: colors.text, marginBottom: 0 }]}>{recipe.title}</Text>
                        <View style={[styles.globalBadge, { backgroundColor: recipe.is_global ? colors.tint + '15' : colors.border + '15' }]}>
                          <Ionicons name={recipe.is_global ? 'globe-outline' : 'person-outline'} size={10} color={recipe.is_global ? colors.tint : colors.textMuted} />
                          <Text style={[styles.globalBadgeText, { color: recipe.is_global ? colors.tint : colors.textMuted }]}>
                            {recipe.is_global ? 'ส่วนกลาง' : 'ส่วนตัว'}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.metaRow}>
                        <View style={styles.metaItem}>
                          <Ionicons name="time-outline" size={13} color={colors.textMuted} />
                          <Text style={[styles.metaText, { color: colors.textMuted }]}>{recipe.prep_time}</Text>
                        </View>
                        <View style={styles.metaItem}>
                          <Ionicons name="speedometer-outline" size={13} color={colors.textMuted} />
                          <Text style={[styles.metaText, { color: colors.textMuted }]}>ระดับ: {recipe.difficulty}</Text>
                        </View>
                      </View>
                    </View>
                    
                    {/* Favorite Toggle button */}
                    <Pressable
                      style={{ padding: 6 }}
                      onPress={() => user ? toggleFavorite(recipe.id) : setAuthModalVisible(true)}
                    >
                      <Ionicons
                        name={recipe.is_favorite ? 'heart' : 'heart-outline'}
                        size={22}
                        color={recipe.is_favorite ? colors.notification : colors.textMuted}
                      />
                    </Pressable>
                  </View>

                  {/* Matching Indicator bar */}
                  {hasIngredients && (
                    <View style={styles.cardMatchingSection}>
                      <View style={[styles.matchBadge, { backgroundColor: badgeColor + '15' }]}>
                        <Text style={[styles.matchBadgeText, { color: badgeColor }]}>
                          {isMatch100 ? 'วัตถุดิบครบถ้วน 100%' : `วัตถุดิบที่มี: ${recipe.matchPercentage}%`}
                        </Text>
                      </View>
                      {recipe.missingIngredients && recipe.missingIngredients.length > 0 && (
                        <Text style={[styles.missingLabel, { color: colors.textMuted }]} numberOfLines={1}>
                          ขาด: {recipe.missingIngredients.join(', ')}
                        </Text>
                      )}
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Floating Add Recipe Button */}
      <Pressable
        style={[styles.fabBtn, { backgroundColor: colors.text }]}
        onPress={() => user ? setAddModalVisible(true) : setAuthModalVisible(true)}
      >
        <Ionicons name={user?.role === 'admin' ? 'globe-outline' : 'add'} size={20} color="#FFF" />
        <Text style={styles.fabBtnText}>
          {user?.role === 'admin' ? 'สร้างสูตรอาหารส่วนกลาง' : 'แชร์สูตรอาหาร'}
        </Text>
      </Pressable>

      {/* 1. Recipe Details Modal (Bespoke layout with checkmarks and shopping icons) */}
      {selectedRecipe && (
        <Modal
          animationType="slide"
          transparent={true}
          visible={selectedRecipe !== null}
          onRequestClose={() => setSelectedRecipe(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.detailModalContainer, { backgroundColor: colors.background }]}>
              {/* Header card */}
              <View style={[styles.detailModalHeader, { borderBottomColor: colors.border }]}>
                <Text style={[styles.detailModalTitle, { color: colors.text }]}>{selectedRecipe.title}</Text>
                
                <View style={styles.detailMetaRow}>
                  <Text style={[styles.detailMetaText, { color: colors.textMuted }]}>⏱️ {selectedRecipe.prep_time}</Text>
                  <Text style={[styles.detailMetaText, { color: colors.textMuted }]}>🔥 ระดับ: {selectedRecipe.difficulty}</Text>
                  <Text style={[styles.detailMetaText, { color: colors.textMuted }]}>
                    {selectedRecipe.is_global ? '🌐 เมนูทั่วไป' : '🍳 สูตรของคุณ'}
                  </Text>
                </View>
                
                <Pressable style={styles.modalCloseBtn} onPress={() => setSelectedRecipe(null)}>
                  <Ionicons name="close" size={22} color={colors.text} />
                </Pressable>
              </View>

              <ScrollView style={{ padding: 18 }}>
                {/* Ingredients section */}
                <Text style={[styles.modalSectionTitle, { color: colors.text }]}>วัตถุดิบที่ต้องใช้</Text>
                <View style={styles.ingredientListContainer}>
                  {selectedRecipe.ingredients?.map((ing, idx) => {
                    // Check if this ingredient is matched (present in fridge)
                    const isMatched = selectedRecipe.matchedIngredients?.includes(ing.name);

                    return (
                      <View
                        key={idx}
                        style={[
                          styles.ingredientDetailRow,
                          {
                            backgroundColor: isMatched ? colors.status.fresh + '10' : colors.notification + '10',
                            borderColor: isMatched ? colors.status.fresh + '20' : colors.notification + '20',
                          }
                        ]}
                      >
                        <Ionicons
                          name={isMatched ? 'checkmark-circle' : 'cart-outline'}
                          size={18}
                          color={isMatched ? colors.status.fresh : colors.notification}
                        />
                        <Text
                          style={[
                            styles.ingredientName,
                            {
                              color: colors.text,
                              textDecorationLine: isMatched ? 'line-through' : 'none',
                              opacity: isMatched ? 0.7 : 1,
                            }
                          ]}
                        >
                          {ing.name}
                        </Text>
                        <Text style={[styles.ingredientAmount, { color: colors.textMuted }]}>{ing.amount}</Text>
                      </View>
                    );
                  })}
                </View>

                {/* Steps Section */}
                <Text style={[styles.modalSectionTitle, { color: colors.text, marginTop: 24 }]}>ขั้นตอนการปรุง</Text>
                <View style={{ gap: 12, marginBottom: 40 }}>
                  {selectedRecipe.instructions.map((step, idx) => (
                    <View key={idx} style={[styles.stepRow, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                      <View style={[styles.stepNumberCircle, { backgroundColor: colors.tint }]}>
                        <Text style={styles.stepNumberText}>{idx + 1}</Text>
                      </View>
                      <Text style={[styles.stepInstructionText, { color: colors.text }]}>{step}</Text>
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}

      {/* 2. Add Custom Recipe Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={addModalVisible}
        onRequestClose={() => setAddModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.addModalContainer, { backgroundColor: colors.background }]}>
            <View style={[styles.detailModalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.detailModalTitle, { color: colors.text }]}>แชร์สูตรอาหารของคุณ</Text>
              <Pressable style={styles.modalCloseBtn} onPress={() => setAddModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView style={{ padding: 18 }}>
              {/* Form Input fields */}
              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: colors.text }]}>ชื่อเมนูอาหาร</Text>
                <TextInput
                  style={[styles.formInput, { color: colors.text, borderColor: colors.border }]}
                  placeholder="เช่น ผักบุ้งไฟแดงสูตรยาย"
                  placeholderTextColor={colors.textMuted}
                  value={newTitle}
                  onChangeText={setNewTitle}
                />
              </View>

              <View style={styles.formSplitRow}>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>เวลาในการเตรียม</Text>
                  <TextInput
                    style={[styles.formInput, { color: colors.text, borderColor: colors.border }]}
                    placeholder="เช่น 15 นาที"
                    placeholderTextColor={colors.textMuted}
                    value={newPrepTime}
                    onChangeText={setNewPrepTime}
                  />
                </View>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={[styles.formLabel, { color: colors.text }]}>ระดับความยาก</Text>
                  <TextInput
                    style={[styles.formInput, { color: colors.text, borderColor: colors.border }]}
                    placeholder="ง่าย / ปานกลาง / ยาก"
                    placeholderTextColor={colors.textMuted}
                    value={newDifficulty}
                    onChangeText={setNewDifficulty}
                  />
                </View>
              </View>

              {/* Dynamic Ingredients rows */}
              <View style={styles.dynamicHeader}>
                <Text style={[styles.formLabel, { color: colors.text }]}>ส่วนผสมที่ใช้</Text>
                <Pressable onPress={handleAddIngredientRow} style={styles.addRowBtn}>
                  <Ionicons name="add-circle" size={16} color={colors.tint} />
                  <Text style={[styles.addRowBtnText, { color: colors.tint }]}>เพิ่มวัตถุดิบ</Text>
                </Pressable>
              </View>

              {newIngredients.map((ing, idx) => (
                <View key={idx} style={styles.dynamicRow}>
                  <TextInput
                    style={[styles.dynamicInput, { flex: 2, color: colors.text, borderColor: colors.border }]}
                    placeholder="ชื่อวัตถุดิบ เช่น ผักบุ้ง"
                    placeholderTextColor={colors.textMuted}
                    value={ing.name}
                    onChangeText={(val) => handleIngredientChange(idx, 'name', val)}
                  />
                  <TextInput
                    style={[styles.dynamicInput, { flex: 1, color: colors.text, borderColor: colors.border }]}
                    placeholder="ปริมาณ เช่น 1 กำ"
                    placeholderTextColor={colors.textMuted}
                    value={ing.amount}
                    onChangeText={(val) => handleIngredientChange(idx, 'amount', val)}
                  />
                  {newIngredients.length > 1 && (
                    <Pressable onPress={() => handleRemoveIngredientRow(idx)} style={styles.removeRowBtn}>
                      <Ionicons name="trash-outline" size={18} color={colors.notification} />
                    </Pressable>
                  )}
                </View>
              ))}

              {/* Dynamic steps rows */}
              <View style={[styles.dynamicHeader, { marginTop: 16 }]}>
                <Text style={[styles.formLabel, { color: colors.text }]}>ขั้นตอนการทำ</Text>
                <Pressable onPress={handleAddStepRow} style={styles.addRowBtn}>
                  <Ionicons name="add-circle" size={16} color={colors.tint} />
                  <Text style={[styles.addRowBtnText, { color: colors.tint }]}>เพิ่มขั้นตอน</Text>
                </Pressable>
              </View>

              {newSteps.map((step, idx) => (
                <View key={idx} style={styles.dynamicRow}>
                  <View style={[styles.stepCountCircle, { backgroundColor: colors.border }]}>
                    <Text style={{ fontSize: 11, fontWeight: 'bold', color: colors.text }}>{idx + 1}</Text>
                  </View>
                  <TextInput
                    style={[styles.dynamicInput, { flex: 1, color: colors.text, borderColor: colors.border }]}
                    placeholder="เช่น หั่นผักเตรียมไว้..."
                    placeholderTextColor={colors.textMuted}
                    value={step}
                    onChangeText={(val) => handleStepChange(idx, val)}
                  />
                  {newSteps.length > 1 && (
                    <Pressable onPress={() => handleRemoveStepRow(idx)} style={styles.removeRowBtn}>
                      <Ionicons name="trash-outline" size={18} color={colors.notification} />
                    </Pressable>
                  )}
                </View>
              ))}

              <View style={{ height: 30 }} />

              <Pressable
                style={[styles.saveBtn, { backgroundColor: newTitle.trim() ? colors.tint : colors.border }]}
                onPress={handleSaveRecipe}
                disabled={!newTitle.trim()}
              >
                <Text style={[styles.saveBtnText, { color: newTitle.trim() ? '#FFF' : colors.textMuted }]}>
                  บันทึกสูตรอาหาร
                </Text>
              </Pressable>

              <View style={{ height: 50 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* 3. Auth Warning Modal for Guest Users */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={authModalVisible}
        onRequestClose={() => setAuthModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.authWarningCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
            <Ionicons name="lock-closed-outline" size={44} color={colors.notification} style={{ marginBottom: 12 }} />
            <Text style={[styles.authWarningTitle, { color: colors.text }]}>เฉพาะสมาชิกเท่านั้น 🔒</Text>
            <Text style={[styles.authWarningSub, { color: colors.textMuted }]}>
              กรุณาเข้าสู่ระบบเพื่อใช้งานระบบเมนูโปรดและบันทึกแชร์สูตรอาหารส่วนตัวของคุณ
            </Text>
            
            <View style={styles.authWarningActions}>
              <Pressable
                style={[styles.authWarningBtn, { borderColor: colors.border }]}
                onPress={() => setAuthModalVisible(false)}
              >
                <Text style={[styles.btnText, { color: colors.text }]}>ภายหลัง</Text>
              </Pressable>
              
              <Pressable
                style={[styles.authWarningBtn, { backgroundColor: colors.tint, borderColor: colors.tint }]}
                onPress={() => {
                  setAuthModalVisible(false);
                  router.push('/auth/login');
                }}
              >
                <Text style={[styles.btnText, { color: '#FFF' }]}>เข้าสู่ระบบ</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  subTabContainer: {
    flexDirection: 'row',
    height: 48,
    borderBottomWidth: 1.5,
    borderBottomColor: '#EBE7DF',
  },
  subTabButton: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  activeSubTab: {
    borderBottomWidth: 3,
  },
  subTabText: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  listContainer: {
    padding: 20,
    paddingBottom: 100, // Safe padding for FAB
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  recipeCard: {
    borderWidth: 1.5,
    borderRadius: 20,
    padding: 16,
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 8,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  recipeTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    letterSpacing: -0.2,
    marginBottom: 4,
  },
  metaRow: {
    flexDirection: 'row',
    gap: 12,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 11,
    fontWeight: '500',
  },
  cardMatchingSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#EBE7DF',
    paddingTop: 10,
  },
  matchBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  matchBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  missingLabel: {
    fontSize: 10,
    flex: 1,
  },
  fabBtn: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  fabBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(47, 62, 70, 0.4)',
    justifyContent: 'flex-end',
  },
  detailModalContainer: {
    height: '85%',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 10,
  },
  detailModalHeader: {
    padding: 20,
    borderBottomWidth: 1.5,
    position: 'relative',
  },
  detailModalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    maxWidth: '85%',
  },
  detailMetaRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6,
  },
  detailMetaText: {
    fontSize: 11,
    fontWeight: '600',
  },
  modalCloseBtn: {
    position: 'absolute',
    top: 20,
    right: 20,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(47, 62, 70, 0.05)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalSectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  ingredientListContainer: {
    gap: 8,
  },
  ingredientDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  ingredientName: {
    fontSize: 13,
    fontWeight: 'bold',
    flex: 1,
  },
  ingredientAmount: {
    fontSize: 12,
    fontWeight: '500',
  },
  stepRow: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderWidth: 1.5,
    borderRadius: 16,
  },
  stepNumberCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepNumberText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  stepInstructionText: {
    fontSize: 13,
    flex: 1,
    lineHeight: 18,
  },
  addModalContainer: {
    height: '90%',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },
  formGroup: {
    marginBottom: 14,
    gap: 6,
  },
  formLabel: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  formInput: {
    height: 44,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 13,
    backgroundColor: '#FFF',
  },
  formSplitRow: {
    flexDirection: 'row',
    gap: 12,
  },
  dynamicHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  addRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addRowBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  dynamicRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
    alignItems: 'center',
  },
  dynamicInput: {
    height: 40,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 10,
    fontSize: 13,
    backgroundColor: '#FFF',
  },
  removeRowBtn: {
    padding: 6,
  },
  stepCountCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtn: {
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  authWarningCard: {
    width: '85%',
    maxWidth: 320,
    borderWidth: 1.5,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    alignSelf: 'center',
    marginTop: 'auto',
    marginBottom: 'auto',
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 15,
    elevation: 5,
  },
  authWarningTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  authWarningSub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  authWarningActions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  authWarningBtn: {
    flex: 1,
    height: 42,
    borderWidth: 1.5,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  globalBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  globalBadgeText: {
    fontSize: 9,
    fontWeight: 'bold',
  },
});
