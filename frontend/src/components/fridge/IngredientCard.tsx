import { ColorTheme } from '@/constants/Colors';
import { Ingredient } from '@/services/api';
import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CATEGORY_MAP } from './CategorySelector';

interface IngredientCardProps {
  item: Ingredient;
  onUpdate: (id: string, data: { name: string; category: string; quantity: number; unit: string; expiryDate: string }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  colors: ColorTheme;
}

export const IngredientCard: React.FC<IngredientCardProps> = ({
  item,
  onUpdate,
  onDelete,
  colors,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(item.name);
  const [editQty, setEditQty] = useState(item.quantity.toString());
  const [editUnit, setEditUnit] = useState(item.unit);
  const [editExpiryDate, setEditExpiryDate] = useState(item.expiry_date.split('T')[0]);

  const handleStartEditing = () => {
    setEditName(item.name);
    setEditQty(item.quantity.toString());
    setEditUnit(item.unit);
    setEditExpiryDate(item.expiry_date.split('T')[0]);
    setIsEditing(true);
  };

  const handleSave = async () => {
    if (!editName.trim()) return;
    try {
      await onUpdate(item.id, {
        name: editName,
        category: item.category,
        quantity: parseFloat(editQty) || 1,
        unit: editUnit,
        expiryDate: editExpiryDate,
      });
      setIsEditing(false);
    } catch (e) {
      console.error(e);
    }
  };

  const handleConsume = async () => {
    if (item.quantity > 1) {
      try {
        await onUpdate(item.id, {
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
      try {
        await onDelete(item.id);
      } catch (e) {
        console.error(e);
      }
    }
  };

  // Freshness status color
  let statusColor = colors.status.fresh;
  if (item.days_left !== undefined) {
    if (item.days_left <= 0) statusColor = colors.status.expired;
    else if (item.days_left <= 3) statusColor = colors.status.expiringSoon;
  }

  return (
    <View
      style={[
        styles.itemCard,
        {
          backgroundColor: colors.cardBackground,
          borderColor: isEditing ? colors.tint : colors.border,
        }
      ]}
    >
      {isEditing ? (
        <View style={styles.editFormContainer}>
          <View style={styles.editFormRow}>
            <TextInput
              style={[styles.editInput, { flex: 2, color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
              value={editName}
              onChangeText={setEditName}
            />
            <TextInput
              style={[styles.editInput, { flex: 0.8, color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
              keyboardType="numeric"
              value={editQty}
              onChangeText={setEditQty}
            />
            <TextInput
              style={[styles.editInput, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
              value={editUnit}
              onChangeText={setEditUnit}
            />
          </View>

          <View style={styles.editFormRow}>
            <View style={styles.inputWrapper}>
              <Text style={styles.editLabel}>หมดอายุวันที่:</Text>
              <TextInput
                style={[styles.editInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
                placeholder="YYYY-MM-DD"
                value={editExpiryDate}
                onChangeText={setEditExpiryDate}
              />
            </View>
          </View>

          <View style={styles.editActionRow}>
            <Pressable
              style={[styles.editBtn, { borderColor: colors.border }]}
              onPress={() => setIsEditing(false)}
            >
              <Text style={[styles.editBtnText, { color: colors.text }]}>ยกเลิก</Text>
            </Pressable>
            <Pressable
              style={[styles.editBtn, { backgroundColor: colors.tint, borderColor: colors.tint }]}
              onPress={handleSave}
            >
              <Text style={[styles.editBtnText, { color: colors.onTint }]}>บันทึก</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.cardContent}>
          <View style={styles.cardInfo}>
            <View style={styles.titleRow}>
              <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={1}>
                {item.name}
              </Text>
              <Pressable onPress={handleStartEditing} style={styles.pencilButton}>
                <Ionicons name="pencil" size={14} color={colors.textMuted} />
              </Pressable>
            </View>
            <Text style={[styles.itemCategory, { color: colors.textMuted }]}>
              {CATEGORY_MAP[item.category]?.label || item.category}
            </Text>

            <View style={[styles.freshnessBadge, { backgroundColor: statusColor + '18' }]}>
              <View style={[styles.badgeDot, { backgroundColor: statusColor }]} />
              <Text style={[styles.freshnessText, { color: item.days_left <= 0 ? colors.notificationText : colors.text }]}>
                {item.days_left === undefined || item.days_left < 0
                  ? 'หมดอายุแล้ว'
                  : item.days_left === 0
                    ? 'หมดอายุวันนี้'
                    : `อีก ${item.days_left} วันหมดอายุ`}
              </Text>
            </View>
          </View>

          <View style={styles.cardActions}>
            <View style={[styles.qtyBadge, { backgroundColor: colors.border }]}>
              <Text style={[styles.qtyText, { color: colors.text }]}>
                {item.quantity} {item.unit}
              </Text>
            </View>

            <Pressable
              style={[styles.consumeBtn, { backgroundColor: colors.notification }]}
              onPress={handleConsume}
            >
              <Ionicons name="restaurant" size={14} color={colors.onNotification} />
              <Text style={[styles.consumeBtnText, { color: colors.onNotification }]}>ทานแล้ว</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  itemCard: {
    borderWidth: 1.5,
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
  pencilButton: {
    padding: 4,
  },
  itemCategory: {
    fontSize: 11,
    fontWeight: '500',
  },
  freshnessBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  freshnessText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  qtyBadge: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  qtyText: {
    fontSize: 11,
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
    fontSize: 11,
    fontWeight: 'bold',
  },
  editFormContainer: {
    gap: 10,
  },
  editFormRow: {
    flexDirection: 'row',
    gap: 8,
  },
  inputWrapper: {
    flex: 1,
  },
  editInput: {
    height: 38,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    fontSize: 13,
  },
  editLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#8FADB0',
    marginBottom: 4,
  },
  editActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
  editBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  editBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
});
