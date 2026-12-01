import type { Ingredient } from '@/services/api';

export const EXPIRY_ALERT_DAYS = 3;

export const needsExpiryAlert = (item: Ingredient) =>
  Number.isFinite(item.days_left) && item.days_left <= EXPIRY_ALERT_DAYS;

export const isQuickRecipeIngredient = (item: Ingredient) =>
  needsExpiryAlert(item) && item.days_left >= 0;

export const formatIngredientDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};
