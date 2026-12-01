import { useEffect, useMemo, useState } from 'react';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomAlertModal } from '@/components/common/CustomAlertModal';
import type { ColorTheme } from '@/constants/Colors';
import { api } from '@/services/api';
import type { Recipe } from '@/services/api';
import { useFridge } from '@/store/FridgeStore';
import { isQuickRecipeIngredient } from '@/utils/ingredientExpiry';

type QuickRecipe = Recipe & { nearExpiryMatchCount?: number };
type AlertConfig = Omit<ComponentProps<typeof CustomAlertModal>, 'visible' | 'colors' | 'onClose'>;

interface Props {
  colors: ColorTheme;
  onSelectRecipe: (recipe: Recipe) => void;
  onAuthRequired: () => void;
}

export function QuickRecipeSection({ colors, onSelectRecipe, onAuthRequired }: Props) {
  const { ingredients, isLoading, user, refreshData } = useFridge();
  const [recommendations, setRecommendations] = useState<QuickRecipe[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [alert, setAlert] = useState<AlertConfig | null>(null);
  const [reload, setReload] = useState(0);
  const userId = user?.id ?? 'guest';
  const ingredientNames = useMemo(() => (
    [...new Set(ingredients.filter(isQuickRecipeIngredient).map(item => item.name))]
  ), [ingredients]);

  useEffect(() => {
    setRecommendations([]);
    setLoadError(false);
    if (ingredientNames.length === 0) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    void api.getQuickRecommendRecipes()
      .then(items => { if (active) setRecommendations(items); })
      .catch(() => { if (active) setLoadError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [ingredientNames, userId, reload]);

  const generateRecipe = async () => {
    setAlert(null);
    setGenerating(true);
    try {
      const recipe = await api.generateAIQuickRecipe(ingredientNames);
      await refreshData();
      setReload(value => value + 1);
      setAlert({
        title: 'สร้างเมนูสำเร็จ',
        message: 'บันทึกสูตร «' + recipe.title + '» ในหน้าสูตรอาหารแล้ว',
        icon: 'checkmark-circle-outline',
        iconColor: colors.status.fresh,
        confirmText: 'ดูสูตรอาหาร',
        cancelText: 'ปิด',
        onConfirm: () => {
          setAlert(null);
          onSelectRecipe(recipe);
        },
      });
    } catch (error) {
      setAlert({
        title: 'สร้างสูตรอาหารไม่สำเร็จ',
        message: error instanceof Error ? error.message : 'กรุณาลองอีกครั้ง',
        icon: 'alert-circle-outline',
        iconColor: colors.notification,
      });
    } finally {
      setGenerating(false);
    }
  };

  const confirmGeneration = () => {
    if (!user) {
      onAuthRequired();
      return;
    }
    setAlert({
      title: 'ปรุงเมนูด่วนด้วย AI Chef',
      message: 'สร้างสูตรจากวัตถุดิบใกล้หมดอายุเหล่านี้ไหม? ' + ingredientNames.join(', '),
      icon: 'restaurant-outline',
      confirmText: 'สร้างสูตร',
      onConfirm: generateRecipe,
    });
  };

  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.panel, { borderColor: colors.border, backgroundColor: colors.cardBackground }]}>
          <Text style={[styles.title, { color: colors.text }]}>ปรุงเมนูด่วนด้วย AI Chef</Text>
          {isLoading && ingredientNames.length === 0 ? (
            <ActivityIndicator color={colors.tint} />
          ) : ingredientNames.length === 0 ? (
            <Text style={[styles.detail, { color: colors.textMuted }]}>ตอนนี้ไม่มีวัตถุดิบใกล้หมดอายุสำหรับแนะนำเมนู</Text>
          ) : (
            <>
              <Text style={[styles.detail, { color: colors.textMuted }]}>วัตถุดิบที่ควรใช้ก่อน</Text>
              <Text style={[styles.detail, { color: colors.text }]}>{ingredientNames.join(', ')}</Text>
              <Pressable
                accessibilityRole="button"
                disabled={generating}
                onPress={confirmGeneration}
                style={[styles.generateButton, { backgroundColor: colors.tint }]}
              >
                {generating && <ActivityIndicator color="#FFF" size="small" />}
                <Text style={styles.generateLabel}>{generating ? 'กำลังสร้างเมนู...' : 'ปรุงเมนูใหม่ด้วย AI'}</Text>
              </Pressable>
            </>
          )}
        </View>

        {ingredientNames.length > 0 && (
          <>
            <Text style={[styles.title, { color: colors.text }]}>สูตรที่ใช้วัตถุดิบใกล้หมดอายุ</Text>
            {loading ? (
              <ActivityIndicator color={colors.tint} />
            ) : loadError ? (
              <Pressable accessibilityRole="button" onPress={() => setReload(value => value + 1)}>
                <Text style={[styles.detail, { color: colors.notification }]}>โหลดสูตรไม่สำเร็จ แตะเพื่อลองอีกครั้ง</Text>
              </Pressable>
            ) : recommendations.length === 0 ? (
              <Text style={[styles.detail, { color: colors.textMuted }]}>ยังไม่มีสูตรที่ตรงกับวัตถุดิบเหล่านี้</Text>
            ) : recommendations.map(recipe => (
              <Pressable
                accessibilityRole="button"
                key={recipe.id}
                onPress={() => onSelectRecipe(recipe)}
                style={[styles.panel, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
              >
                <View style={styles.recipeHeading}>
                  <Text style={[styles.recipeTitle, { color: colors.text }]}>{recipe.title}</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                </View>
                <Text style={[styles.detail, { color: colors.textMuted }]}>
                  {recipe.prep_time} · {recipe.difficulty} · วัตถุดิบครบ {recipe.matchPercentage}%
                </Text>
                {recipe.matchedIngredients?.length > 0 && (
                  <Text style={[styles.detail, { color: colors.textMuted }]} numberOfLines={2}>
                    มีในตู้เย็น {recipe.matchedIngredients.join(', ')}
                  </Text>
                )}
                {!!recipe.nearExpiryMatchCount && (
                  <Text style={[styles.detail, { color: colors.text }]}>
                    ใช้วัตถุดิบใกล้หมดอายุ {recipe.nearExpiryMatchCount} รายการ
                  </Text>
                )}
              </Pressable>
            ))}
          </>
        )}
      </ScrollView>

      {alert && <CustomAlertModal {...alert} visible onClose={() => setAlert(null)} colors={colors} />}
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 14 },
  panel: { gap: 8, padding: 16, borderRadius: 16, borderWidth: 1 },
  title: { fontSize: 16, fontWeight: '700' },
  detail: { fontSize: 13, lineHeight: 19 },
  recipeHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  recipeTitle: { flex: 1, fontSize: 15, fontWeight: '700' },
  generateButton: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start',
    gap: 8, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10,
  },
  generateLabel: { color: '#FFF', fontWeight: '700', fontSize: 13 },
});
