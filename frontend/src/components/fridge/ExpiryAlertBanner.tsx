import React from 'react';
import { StyleSheet, View, Text, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Ingredient } from '@/services/api';
import { ColorTheme } from '@/constants/Colors';

interface ExpiryAlertBannerProps {
  items: Ingredient[];
  colors: ColorTheme;
}

export const ExpiryAlertBanner: React.FC<ExpiryAlertBannerProps> = ({
  items,
  colors,
}) => {
  if (items.length === 0) return null;
  const title = items.some((item) => item.days_left < 0) ? 'ตรวจวันหมดอายุ' : 'ของที่ควรใช้ก่อน';

  return (
    <View style={[styles.alertBanner, { backgroundColor: colors.notification }]}>
      <View style={styles.alertHeader}>
        <Ionicons name="warning-outline" size={20} color={colors.onNotification} />
        <Text style={[styles.alertHeaderText, { color: colors.onNotification }]}>{title} ({items.length} รายการ)</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.alertList}>
        {items.map((item) => (
          <View key={item.id} style={styles.alertChip}>
            <Text style={[styles.alertChipText, { color: colors.onNotification }]}>
              {item.name} ({item.days_left === 0 ? 'หมดวันนี้' : item.days_left === undefined || item.days_left < 0 ? 'หมดอายุแล้ว' : `อีก ${item.days_left} วัน`})
            </Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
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
    fontSize: 13,
    fontWeight: '600',
  },
});
