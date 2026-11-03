import type { ColorTheme } from '@/constants/Colors';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

interface LoginRequiredNoticeProps {
  colors: ColorTheme;
  title: string;
  message: string;
  actionLabel: string;
  onLogin: () => void;
}

export function LoginRequiredNotice({ colors, title, message, actionLabel, onLogin }: LoginRequiredNoticeProps) {
  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.container}>
      <View style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
        <Ionicons name="lock-closed-outline" size={44} color={colors.tint} />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.message, { color: colors.textMuted }]}>{message}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={onLogin}
          style={[styles.button, { backgroundColor: colors.tint }]}
        >
          <Ionicons name="log-in-outline" size={20} color={colors.cardBackground} />
          <Text style={[styles.buttonLabel, { color: colors.cardBackground }]}>{actionLabel}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  card: { width: '100%', alignItems: 'center', borderWidth: 1, borderRadius: 24, padding: 24, gap: 16 },
  title: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  message: { fontSize: 15, lineHeight: 24, textAlign: 'center' },
  button: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 16, paddingHorizontal: 20, borderRadius: 14, gap: 8 },
  buttonLabel: { fontSize: 16, fontWeight: '700' },
});
