import React, { useState } from 'react';
import { StyleSheet, View, Text, Modal, Pressable, TextInput, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ColorTheme } from '@/constants/Colors';

interface AddRecipeModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (data: {
    title: string;
    prepTime: string;
    difficulty: string;
    instructions: string[];
    ingredients: { name: string; amount: string }[];
  }) => Promise<void>;
  colors: ColorTheme;
  isAdmin: boolean;
}

export const AddRecipeModal: React.FC<AddRecipeModalProps> = ({
  visible,
  onClose,
  onSave,
  colors,
  isAdmin,
}) => {
  const [newTitle, setNewTitle] = useState('');
  const [newPrepTime, setNewPrepTime] = useState('15 นาที');
  const [newDifficulty, setNewDifficulty] = useState('ง่าย');
  const [newIngredients, setNewIngredients] = useState<{ name: string; amount: string }[]>([
    { name: '', amount: '' }
  ]);
  const [newSteps, setNewSteps] = useState<string[]>(['']);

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

    const ingredientsToSave = newIngredients.filter(i => i.name.trim() !== '');
    const stepsToSave = newSteps.filter(s => s.trim() !== '');

    try {
      await onSave({
        title: newTitle,
        prepTime: newPrepTime,
        difficulty: newDifficulty,
        instructions: stepsToSave,
        ingredients: ingredientsToSave,
      });

      // Clear Form and Close
      setNewTitle('');
      setNewPrepTime('15 นาที');
      setNewDifficulty('ง่าย');
      setNewIngredients([{ name: '', amount: '' }]);
      setNewSteps(['']);
      onClose();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.addModalContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.detailModalHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.detailModalTitle, { color: colors.text }]}>
              {isAdmin ? 'สร้างสูตรอาหารส่วนกลาง' : 'แชร์สูตรอาหารของคุณ'}
            </Text>
            <Pressable style={styles.modalCloseBtn} onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView style={styles.scrollContainer}>
            {/* Form Input fields */}
            <View style={styles.formGroup}>
              <Text style={[styles.formLabel, { color: colors.text }]}>ชื่อเมนูอาหาร</Text>
              <TextInput
                style={[styles.formInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardBackground }]}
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
                  style={[styles.formInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardBackground }]}
                  placeholder="เช่น 15 นาที"
                  placeholderTextColor={colors.textMuted}
                  value={newPrepTime}
                  onChangeText={setNewPrepTime}
                />
              </View>
              <View style={[styles.formGroup, { flex: 1 }]}>
                <Text style={[styles.formLabel, { color: colors.text }]}>ระดับความยาก</Text>
                <TextInput
                  style={[styles.formInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardBackground }]}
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
                  style={[styles.dynamicInput, { flex: 2, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardBackground }]}
                  placeholder="ชื่อวัตถุดิบ เช่น ผักบุ้ง"
                  placeholderTextColor={colors.textMuted}
                  value={ing.name}
                  onChangeText={(val) => handleIngredientChange(idx, 'name', val)}
                />
                <TextInput
                  style={[styles.dynamicInput, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardBackground }]}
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
                  style={[styles.dynamicInput, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardBackground }]}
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

            <View style={styles.spacer} />

            <Pressable
              style={[styles.saveBtn, { backgroundColor: newTitle.trim() ? colors.tint : colors.border }]}
              onPress={handleSaveRecipe}
              disabled={!newTitle.trim()}
            >
              <Text style={[styles.saveBtnText, { color: newTitle.trim() ? '#FFF' : colors.textMuted }]}>
                {isAdmin ? 'บันทึกสูตรอาหารส่วนกลาง' : 'บันทึกสูตรอาหาร'}
              </Text>
            </Pressable>

            <View style={styles.bottomSpacer} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(47, 62, 70, 0.4)',
    justifyContent: 'flex-end',
  },
  addModalContainer: {
    height: '90%',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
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
  scrollContainer: {
    padding: 18,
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
  spacer: {
    height: 30,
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
  bottomSpacer: {
    height: 50,
  },
});
