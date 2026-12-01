import React from 'react';
import { StyleSheet, ScrollView, Pressable, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ColorTheme } from '@/constants/Colors';

interface CategorySelectorProps {
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
  colors: ColorTheme;
}

export const CATEGORY_MAP: Record<string, { label: string; icon: string }> = {
  All: { label: 'ทั้งหมด', icon: 'grid-outline' },
  Dairy: { label: 'นม/เนย', icon: 'egg-outline' },
  Meat: { label: 'เนื้อสัตว์', icon: 'git-commit-outline' },
  Seafood: { label: 'อาหารทะเล', icon: 'boat-outline' },
  Fruits: { label: 'ผลไม้', icon: 'nutrition-outline' },
  Vegetables: { label: 'ผักสด', icon: 'leaf-outline' },
  Frozen: { label: 'แช่แข็ง', icon: 'snow-outline' },
  Snacks: { label: 'ขนม/ของว่าง', icon: 'pizza-outline' },
  Beverages: { label: 'เครื่องดื่ม', icon: 'wine-outline' },
  Pantry: { label: 'แห้ง/เครื่องปรุง', icon: 'archive-outline' },
};

export const CategorySelector: React.FC<CategorySelectorProps> = ({
  selectedCategory,
  onSelectCategory,
  colors,
}) => {
  return (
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
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelectCategory(key)}
            style={[
              styles.categoryChip,
              {
                backgroundColor: isSelected ? colors.tint : colors.cardBackground,
                borderColor: isSelected ? colors.tint : colors.border
              }
            ]}
          >
            <Ionicons name={value.icon as any} size={16} color={isSelected ? colors.onTint : colors.text} />
            <Text style={[styles.categoryChipText, { color: isSelected ? colors.onTint : colors.text }]}>
              {value.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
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
});
