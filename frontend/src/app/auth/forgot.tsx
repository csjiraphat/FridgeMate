import { Colors } from '@/constants/Colors';
import { api } from '@/services/api';
import { useFridge } from '@/store/FridgeStore';
import { Ionicons } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
import { useState, useEffect } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';

export default function ForgotPasswordScreen() {
  const { forgotPasswordUser } = useFridge();
  const colorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [codeRequested, setCodeRequested] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);

  // Handle countdown decrement
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const requestCode = async () => {
    if (!email.trim()) {
      setError('กรุณากรอกอีเมลผู้ใช้งานของคุณ');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const result = await forgotPasswordUser(email.trim());
      setCode('');
      setCodeRequested(true);
      setSuccessMsg(result.message);
      setCountdown(60); // Start 60-second cooldown
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถขอรหัสได้ กรุณาลองอีกครั้ง');
    } finally {
      setLoading(false);
    }
  };

  const confirmReset = async () => {
    setError(null);
    if (!/^\d{8}$/.test(code)) {
      setError('กรุณากรอกรหัส 8 หลักจากอีเมล');
      return;
    }
    if (password.length < 6 || password !== confirmPassword) {
      setError('กรุณากรอกรหัสผ่านอย่างน้อย 6 ตัวอักษร และยืนยันให้ตรงกัน');
      return;
    }
    setLoading(true);
    try {
      setSuccessMsg(await api.resetPassword(email.trim(), code, password));
      setPassword('');
      setConfirmPassword('');
      setCode('');
      setCompleted(true);
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถตั้งรหัสผ่านใหม่ได้ กรุณาลองอีกครั้ง');
    } finally {
      setLoading(false);
    }
  };

  const inputColors = { color: colors.text, borderColor: colors.border, backgroundColor: colors.background };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header Bar */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.text }]}>กู้คืนรหัสผ่าน</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContainer} keyboardShouldPersistTaps="handled">
        <View style={styles.cardWrapper}>

          <View style={styles.logoContainer}>
            <Image
              source={require('@/assets/images/logo.png')}
              style={styles.logoImage}
              resizeMode="contain"
            />
            <Text style={[styles.logoText, { color: colors.text }]}>กู้คืนรหัสผ่าน</Text>
            <Text style={[styles.logoSub, { color: colors.textMuted }]}>
              ขอรหัสยืนยันทางอีเมลเพื่อตั้งรหัสผ่านใหม่
            </Text>
          </View>

          <View style={[styles.formCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              {completed ? 'ตั้งรหัสผ่านใหม่สำเร็จ' : codeRequested ? 'กรอกรหัสยืนยัน' : 'ระบุอีเมลสมาชิก'}
            </Text>

            {error && (
              <View style={[styles.alertBox, { backgroundColor: colors.notification + '15', borderColor: colors.notification }]}>
                <Ionicons name="alert-circle" size={16} color={colors.notification} />
                <Text accessibilityRole="alert" style={[styles.alertText, { color: colors.notification }]}>{error}</Text>
              </View>
            )}

            {successMsg && (
              <View style={[styles.alertBox, { backgroundColor: colors.status.fresh + '15', borderColor: colors.status.fresh }]}>
                <Ionicons name="checkmark-circle" size={16} color={colors.status.fresh} />
                <Text style={[styles.alertText, { color: colors.status.fresh }]}>{successMsg}</Text>
              </View>
            )}

            {!completed && <View style={styles.formGroup}>
              <Text style={[styles.label, { color: colors.textMuted }]}>อีเมลสมาชิก</Text>
              <TextInput
                style={[styles.input, inputColors]}
                accessibilityLabel="อีเมลสมาชิก"
                placeholder="example@email.com"
                placeholderTextColor={colors.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
                editable={!codeRequested && !loading}
              />
            </View>}

            {codeRequested && !completed && (
              <>
                <View style={styles.formGroup}>
                  <Text style={[styles.label, { color: colors.textMuted }]}>รหัสยืนยันจากอีเมล</Text>
                  <TextInput
                    style={[styles.input, inputColors]}
                    accessibilityLabel="รหัสยืนยันจากอีเมล"
                    keyboardType="number-pad"
                    autoComplete="one-time-code"
                    maxLength={8}
                    value={code}
                    onChangeText={value => setCode(value.replace(/\D/g, ''))}
                    editable={!loading}
                  />
                </View>
                {[
                  { label: 'รหัสผ่านใหม่', value: password, onChange: setPassword },
                  { label: 'ยืนยันรหัสผ่านใหม่', value: confirmPassword, onChange: setConfirmPassword },
                ].map(field => (
                  <View key={field.label} style={styles.formGroup}>
                    <Text style={[styles.label, { color: colors.textMuted }]}>{field.label}</Text>
                    <TextInput
                      style={[styles.input, inputColors]}
                      accessibilityLabel={field.label}
                      autoComplete="new-password"
                      autoCapitalize="none"
                      secureTextEntry
                      value={field.value}
                      onChangeText={field.onChange}
                      editable={!loading}
                    />
                  </View>
                ))}
                <Pressable
                  accessibilityRole="button"
                  style={[styles.actionBtn, { backgroundColor: colors.tint, marginBottom: 12 }]}
                  onPress={confirmReset}
                  disabled={loading}
                >
                  <Text style={styles.btnText}>ตั้งรหัสผ่านใหม่</Text>
                </Pressable>
              </>
            )}

            {!completed && <Pressable
              accessibilityRole="button"
              style={[
                styles.actionBtn,
                { backgroundColor: countdown > 0 ? colors.border : colors.tint }
              ]}
              onPress={requestCode}
              disabled={loading || countdown > 0}
            >
              {loading ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <>
                  <Ionicons name={countdown > 0 ? "time-outline" : "send-outline"} size={18} color={countdown > 0 ? colors.textMuted : "#FFF"} />
                  <Text style={[styles.btnText, { color: countdown > 0 ? colors.textMuted : "#FFF" }]}>
                    {countdown > 0
                      ? `สามารถขออีกครั้งได้ใน (${countdown} วินาที)`
                      : codeRequested
                      ? 'ขอรหัสยืนยันอีกครั้ง'
                      : 'ขอรหัสยืนยันทางอีเมล'}
                  </Text>
                </>
              )}
            </Pressable>}

            <Link href="/auth/login" asChild>
              <Pressable style={StyleSheet.flatten([styles.actionBtn, { backgroundColor: colors.text, marginTop: 12 }])}>
                <Ionicons name="log-in-outline" size={18} color="#FFF" />
                <Text style={styles.btnText}>กลับไปหน้าเข้าสู่ระบบ</Text>
              </Pressable>
            </Link>
          </View>

        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 54 : 36,
    paddingBottom: 12,
    borderBottomWidth: 1.5,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: 'bold',
  },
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
  logoImage: {
    width: 100,
    height: 100,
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
    lineHeight: 18,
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
  },
  actionBtn: {
    height: 48,
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#C6A880',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 2,
  },
  btnText: {
    fontSize: 15,
    fontWeight: 'bold',
  },
});
