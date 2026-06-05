import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  Pressable,
  ActivityIndicator,
  useColorScheme,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useFridge } from '@/store/FridgeStore';
import { Colors } from '@/constants/Colors';
import { useRouter, Link } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

export default function ForgotPasswordScreen() {
  const { forgotPasswordUser } = useFridge();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [tempCode, setTempCode] = useState<string | null>(null);

  const handleResetPassword = async () => {
    if (!email.trim()) {
      setError('กรุณากรอกอีเมลผู้ใช้งานของคุณ');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    setTempCode(null);
    
    try {
      const result = await forgotPasswordUser(email);
      setSuccessMsg(result.message);
      if (result.tempPasswordHint) {
        setTempCode(result.tempPasswordHint);
      }
    } catch (err: any) {
      setError(err.message || 'ไม่พบอีเมลนี้ในระบบฐานข้อมูล');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scrollContainer} keyboardShouldPersistTaps="handled">
        <View style={styles.cardWrapper}>
          
          <View style={styles.logoContainer}>
            <Text style={styles.logoIcon}>🔑</Text>
            <Text style={[styles.logoText, { color: colors.text }]}>กู้คืนรหัสผ่าน</Text>
            <Text style={[styles.logoSub, { color: colors.textMuted }]}>
              ระบบจะรีเซ็ตรหัสผ่านแบบชั่วคราวให้คุณใช้สำหรับเข้าสู่ระบบใหม่
            </Text>
          </View>

          <View style={[styles.formCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>ระบุอีเมลของท่าน</Text>

            {error && (
              <View style={[styles.alertBox, { backgroundColor: colors.notification + '15', borderColor: colors.notification }]}>
                <Ionicons name="alert-circle" size={16} color={colors.notification} />
                <Text style={[styles.alertText, { color: colors.notification }]}>{error}</Text>
              </View>
            )}

            {successMsg && (
              <View style={[styles.alertBox, { backgroundColor: colors.status.fresh + '15', borderColor: colors.status.fresh }]}>
                <Ionicons name="checkmark-circle" size={16} color={colors.status.fresh} />
                <Text style={[styles.alertText, { color: colors.status.fresh }]}>{successMsg}</Text>
              </View>
            )}

            {/* Simulated reset passcode container for local testability! */}
            {tempCode && (
              <View style={[styles.tempCodeCard, { backgroundColor: colors.border }]}>
                <Text style={[styles.tempCodeLabel, { color: colors.textMuted }]}>
                  รหัสผ่านชั่วคราวที่ถูกจำลองขึ้น (ตรวจสอบได้ที่หน้าต่างเทอร์มินัลหลังบ้าน):
                </Text>
                <Text style={[styles.tempCodeText, { color: colors.text }]}>{tempCode}</Text>
                <Text style={{ fontSize: 10, color: colors.textMuted, marginTop: 4, textAlign: 'center' }}>
                  คัดลอกรหัสผ่านด้านบนเพื่อนำไปล็อกอินและแก้ไขในหน้าโปรไฟล์
                </Text>
              </View>
            )}

            {!successMsg && (
              <View style={styles.formGroup}>
                <Text style={[styles.label, { color: colors.textMuted }]}>อีเมลสมาชิก</Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                  placeholder="example@email.com"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={email}
                  onChangeText={setEmail}
                />
              </View>
            )}

            {!successMsg ? (
              <Pressable
                style={[styles.actionBtn, { backgroundColor: colors.tint }]}
                onPress={handleResetPassword}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFF" size="small" />
                ) : (
                  <>
                    <Ionicons name="send-outline" size={18} color="#FFF" />
                    <Text style={styles.btnText}>ขอรหัสผ่านชั่วคราว</Text>
                  </>
                )}
              </Pressable>
            ) : (
              <Link href="/auth/login" asChild>
                <Pressable style={StyleSheet.flatten([styles.actionBtn, { backgroundColor: colors.text }])}>
                  <Ionicons name="log-in-outline" size={18} color="#FFF" />
                  <Text style={styles.btnText}>กลับไปหน้าเข้าสู่ระบบ</Text>
                </Pressable>
              </Link>
            )}
          </View>

          {!successMsg && (
            <View style={styles.bottomLinkRow}>
              <Link href="/auth/login" asChild>
                <Pressable>
                  <Text style={[styles.backLinkText, { color: colors.tint }]}>ย้อนกลับไปล็อกอิน</Text>
                </Pressable>
              </Link>
            </View>
          )}

        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  cardWrapper: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  logoIcon: {
    fontSize: 52,
    marginBottom: 8,
  },
  logoText: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  logoSub: {
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
  },
  formCard: {
    borderWidth: 1.5,
    borderTopLeftRadius: 24,
    borderBottomRightRadius: 24,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 4,
    padding: 20,
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.04,
    shadowRadius: 16,
    elevation: 3,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    letterSpacing: -0.2,
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 14,
  },
  alertText: {
    fontSize: 12,
    fontWeight: 'bold',
    flex: 1,
  },
  tempCodeCard: {
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 16,
  },
  tempCodeLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 6,
  },
  tempCodeText: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 2,
    textDecorationLine: 'underline',
  },
  formGroup: {
    marginBottom: 14,
    gap: 6,
  },
  label: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  input: {
    height: 44,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    backgroundColor: '#FFF',
  },
  actionBtn: {
    height: 48,
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    shadowColor: '#C6A880',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 2,
  },
  btnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  bottomLinkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 20,
  },
  backLinkText: {
    fontSize: 13,
    fontWeight: 'bold',
  },
});
