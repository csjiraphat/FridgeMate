import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router/react-navigation';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { FridgeProvider, useFridge } from '@/store/FridgeStore';
import { useState } from 'react';
import { Colors } from '@/constants/Colors';
import { Ionicons } from '@expo/vector-icons';

function AppContent() {
  const { user, changePasswordUser, logoutUser } = useFridge();
  const colorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = Colors[colorScheme];

  // Force password change form states
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const handleForceChangePassword = async () => {
    if (!currentPassword.trim() || !newPassword.trim() || !confirmPassword.trim()) {
      setError('กรุณากรอกข้อมูลให้ครบถ้วน');
      return;
    }
    if (newPassword.length < 6) {
      setError('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      await changePasswordUser(currentPassword, newPassword);
      setSuccess('เปลี่ยนรหัสผ่านสำเร็จแล้ว กำลังเข้าสู่ระบบ...');
      // Reset form states
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setError(err.message || 'เกิดข้อผิดพลาดในการเปลี่ยนรหัสผ่าน');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError(null);
    setSuccess(null);
    try {
      await logoutUser();
    } catch {
      setError('ไม่สามารถออกจากระบบได้ กรุณาลองอีกครั้ง');
    }
  };

  const isModalVisible = !!user?.requires_password_change;

  return (
    <>
      <Stack>
        {/* Main Tab interface */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        
        {/* Sub-screens */}
        <Stack.Screen name="item/[id]" options={{ title: 'รายละเอียดวัตถุดิบ' }} />
        <Stack.Screen name="item/add" options={{ presentation: 'modal', title: 'เพิ่มวัตถุดิบด้วยตัวเอง' }} />
        <Stack.Screen name="profile" options={{ title: 'โปรไฟล์ของฉัน' }} />
        <Stack.Screen name="expiry-center" options={{ headerShown: false }} />
        <Stack.Screen
          name="discard-history"
          options={{
            title: 'ประวัติการทิ้ง',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
          }}
        />
        
        {/* Auth screens */}
        <Stack.Screen name="auth/login" options={{ headerShown: false }} />
        <Stack.Screen name="auth/register" options={{ headerShown: false }} />
        <Stack.Screen name="auth/forgot" options={{ headerShown: false }} />
        
        {/* Fallback screen */}
        <Stack.Screen name="+not-found" options={{ title: 'ไม่พบหน้านี้' }} />
      </Stack>

      <Modal
        visible={isModalVisible}
        animationType="slide"
        transparent={false}
      >
        <KeyboardAvoidingView
          style={[styles.modalContainer, { backgroundColor: colors.background }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.modalHeader}>
              <View style={[styles.iconContainer, { backgroundColor: colors.tint + '22' }]}>
                <Ionicons name="shield-checkmark-outline" size={48} color={colors.tint} />
              </View>
              <Text style={[styles.modalTitle, { color: colors.text }]}>กรุณาตั้งรหัสผ่านใหม่</Text>
              <Text style={[styles.modalSubtitle, { color: colors.textMuted }]}>
                คุณเข้าสู่ระบบด้วยรหัสผ่านชั่วคราว เพื่อความปลอดภัยสูงสุด กรุณาเปลี่ยนรหัสผ่านก่อนเข้าใช้บริการแอปพลิเคชัน
              </Text>
            </View>

            <View style={[styles.modalCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
              {error && (
                <View style={[styles.errorBox, { backgroundColor: colors.notification + '11', borderColor: colors.notification }]}>
                  <Ionicons name="alert-circle-outline" size={20} color={colors.notification} />
                  <Text style={[styles.errorText, { color: colors.notification }]}>{error}</Text>
                </View>
              )}
              {success && (
                <View style={[styles.successBox, { backgroundColor: colors.status.fresh + '11', borderColor: colors.status.fresh }]}>
                  <Ionicons name="checkmark-circle-outline" size={20} color={colors.status.fresh} />
                  <Text style={[styles.successText, { color: colors.status.fresh }]}>{success}</Text>
                </View>
              )}

              <View style={styles.formGroup}>
                <Text style={[styles.label, { color: colors.text }]}>รหัสผ่านปัจจุบัน / รหัสผ่านชั่วคราว</Text>
                <View style={[styles.inputWrapper, { borderColor: colors.border, backgroundColor: colors.background }]}>
                  <TextInput
                    style={[styles.input, { color: colors.text }]}
                    placeholder="ป้อนรหัสผ่านปัจจุบันหรือรหัสชั่วคราว"
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry={!showCurrent}
                    value={currentPassword}
                    onChangeText={setCurrentPassword}
                    autoCapitalize="none"
                  />
                  <Pressable onPress={() => setShowCurrent(!showCurrent)} style={styles.eyeBtn}>
                    <Ionicons name={showCurrent ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={[styles.label, { color: colors.text }]}>รหัสผ่านใหม่</Text>
                <View style={[styles.inputWrapper, { borderColor: colors.border, backgroundColor: colors.background }]}>
                  <TextInput
                    style={[styles.input, { color: colors.text }]}
                    placeholder="รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)"
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry={!showNew}
                    value={newPassword}
                    onChangeText={setNewPassword}
                    autoCapitalize="none"
                  />
                  <Pressable onPress={() => setShowNew(!showNew)} style={styles.eyeBtn}>
                    <Ionicons name={showNew ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={[styles.label, { color: colors.text }]}>ยืนยันรหัสผ่านใหม่</Text>
                <View style={[styles.inputWrapper, { borderColor: colors.border, backgroundColor: colors.background }]}>
                  <TextInput
                    style={[styles.input, { color: colors.text }]}
                    placeholder="ป้อนรหัสผ่านใหม่อีกครั้งเพื่อยืนยัน"
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry={!showConfirm}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    autoCapitalize="none"
                  />
                  <Pressable onPress={() => setShowConfirm(!showConfirm)} style={styles.eyeBtn}>
                    <Ionicons name={showConfirm ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
                  </Pressable>
                </View>
              </View>

              <Pressable
                style={[styles.submitBtn, { backgroundColor: colors.tint }]}
                onPress={handleForceChangePassword}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFF" size="small" />
                ) : (
                  <Text style={styles.submitBtnText}>เปลี่ยนรหัสผ่านและเข้าสู่ระบบ</Text>
                )}
              </Pressable>
            </View>

            <Pressable
              style={[styles.logoutBtn, { borderColor: colors.notification }]}
              onPress={handleLogout}
            >
              <Ionicons name="log-out-outline" size={20} color={colors.notification} />
              <Text style={[styles.logoutBtnText, { color: colors.notification }]}>ยกเลิกและออกจากระบบ (Logout)</Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <FridgeProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <AppContent />
        <StatusBar style="auto" />
      </ThemeProvider>
    </FridgeProvider>
  );
}

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
  },
  modalScroll: {
    padding: 24,
    justifyContent: 'center',
    minHeight: '100%',
    gap: 24,
  },
  modalHeader: {
    alignItems: 'center',
    gap: 12,
    marginTop: 20,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 10,
  },
  modalCard: {
    borderWidth: 1.5,
    borderTopLeftRadius: 24,
    borderBottomRightRadius: 24,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 4,
    padding: 20,
    gap: 16,
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.03,
    shadowRadius: 12,
    elevation: 2,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  errorText: {
    fontSize: 13,
    fontWeight: 'bold',
    flex: 1,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  successText: {
    fontSize: 13,
    fontWeight: 'bold',
    flex: 1,
  },
  formGroup: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    height: 44,
    fontSize: 14,
  },
  eyeBtn: {
    padding: 6,
  },
  submitBtn: {
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  submitBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderRadius: 14,
    height: 48,
    gap: 8,
    marginBottom: 20,
  },
  logoutBtnText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
});
