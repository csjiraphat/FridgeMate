import React from 'react';
import { StyleSheet, View, Text, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Recipe, User } from '@/services/api';
import { ColorTheme } from '@/constants/Colors';
import { Image } from 'expo-image';

interface RecipeCardProps {
  recipe: Recipe;
  user: User | null;
  onToggleFavorite: (recipeId: string) => void;
  onAuthRequired: () => void;
  onPress: () => void;
  colors: ColorTheme;
  onEdit?: (recipe: Recipe) => void;
  onDelete?: (recipeId: string) => void;
  onToggleActive?: (recipeId: string, isActive: boolean) => void;
}

export const RecipeCard: React.FC<RecipeCardProps> = ({
  recipe,
  user,
  onToggleFavorite,
  onAuthRequired,
  onPress,
  colors,
  onEdit,
  onDelete,
  onToggleActive,
}) => {
  const hasIngredients = recipe.ingredients && recipe.ingredients.length > 0;
  const isMatch100 = recipe.matchPercentage === 100;
  const isHighMatch = recipe.matchPercentage >= 50;

  // Color of the match badge
  let badgeColor = colors.status.expired; // low
  if (isMatch100) badgeColor = colors.tint; // 100% matched
  else if (isHighMatch) badgeColor = colors.status.fresh; // high matched

  const handleFavoritePress = () => {
    if (user) {
      onToggleFavorite(recipe.id);
    } else {
      onAuthRequired();
    }
  };

  return (
    <Pressable
      style={[styles.recipeCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
      onPress={onPress}
    >
      <View style={styles.cardContentContainer}>
        {recipe.image_url ? (
          <Image
            source={{ uri: recipe.image_url }}
            style={styles.cardImage}
            contentFit="cover"
          />
        ) : null}

        <View style={styles.cardInfoContainer}>
          <View style={styles.cardHeader}>
            <View style={styles.titleColumn}>
              <View style={styles.titleBadgeRow}>
                <Text style={[styles.recipeTitle, { color: colors.text }]} numberOfLines={1}>
                  {recipe.title}
                </Text>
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
            {user?.role !== 'admin' && (
              <Pressable
                style={styles.favoriteBtn}
                onPress={handleFavoritePress}
              >
                <Ionicons
                  name={recipe.is_favorite ? 'heart' : 'heart-outline'}
                  size={22}
                  color={recipe.is_favorite ? colors.notification : colors.textMuted}
                />
              </Pressable>
            )}
          </View>
        </View>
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

      {/* Action Controls Row for Creator or Admin */}
      {(user?.role === 'admin' || recipe.created_by === user?.id) && (
        <View style={[styles.actionRow, { borderTopColor: colors.border }]}>
          <Pressable style={styles.actionButton} onPress={() => onEdit?.(recipe)}>
            <Ionicons name="create-outline" size={14} color={colors.tint} />
            <Text style={[styles.actionText, { color: colors.tint }]}>แก้ไข</Text>
          </Pressable>
          
          {user?.role === 'admin' && (
            <Pressable style={styles.actionButton} onPress={() => onToggleActive?.(recipe.id, recipe.is_active)}>
              <Ionicons name={recipe.is_active ? "eye-off-outline" : "eye-outline"} size={14} color="#D4A373" />
              <Text style={[styles.actionText, { color: "#D4A373" }]}>
                {recipe.is_active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
              </Text>
            </Pressable>
          )}

          <Pressable style={styles.actionButton} onPress={() => onDelete?.(recipe.id)}>
            <Ionicons name="trash-outline" size={14} color={colors.notification} />
            <Text style={[styles.actionText, { color: colors.notification }]}>ลบ</Text>
          </Pressable>
        </View>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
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
  titleColumn: {
    flex: 1,
  },
  titleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    marginBottom: 4,
  },
  recipeTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    letterSpacing: -0.2,
  },
  globalBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  globalBadgeText: {
    fontSize: 9,
    fontWeight: 'bold',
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
  favoriteBtn: {
    padding: 6,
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
  cardContentContainer: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  cardImage: {
    width: 68,
    height: 68,
    borderRadius: 14,
    backgroundColor: '#F7F6F0',
  },
  cardInfoContainer: {
    flex: 1,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#EBE7DF',
    paddingTop: 12,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  actionText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
});
