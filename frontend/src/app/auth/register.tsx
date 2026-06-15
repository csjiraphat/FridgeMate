import { Colors } from '@/constants/Colors';
import { useFridge } from '@/store/FridgeStore';
import { Ionicons } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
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
  Modal,
} from 'react-native';

export default function RegisterScreen() {
  const { registerUser } = useFridge();
  const colorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptPolicy, setAcceptPolicy] = useState(false);
  const [showPolicyModal, setShowPolicyModal] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async () => {
    if (!name.trim() || !email.trim() || !password || !confirmPassword) {
      setError('กรุณากรอกข้อมูลให้ครบถ้วนทุกช่อง');
      return;
    }
    if (password !== confirmPassword) {
      setError('รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }
    if (password.length < 6) {
      setError('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }
    if (!acceptPolicy) {
      setError('กรุณายอมรับเงื่อนไขการใช้งานและนโยบายความเป็นส่วนตัว');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await registerUser(email, password, name);
      // Registered & auto-logged in, navigate to inventory
      router.replace('/(tabs)');
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถสมัครสมาชิกได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setLoading(false);
    }
  };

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
        <Text style={[styles.headerTitle, { color: colors.text }]}>สมัครสมาชิก</Text>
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
            <Text style={[styles.logoText, { color: colors.text }]}>สมัครสมาชิก</Text>
            <Text style={[styles.logoSub, { color: colors.textMuted }]}>
              มาร่วมจัดตู้เย็นของคุณให้เป็นระเบียบและพรีเมียมขึ้น
            </Text>
          </View>

          <View style={[styles.formCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>ข้อมูลสมาชิกใหม่</Text>

            {error && (
              <View style={[styles.errorBox, { backgroundColor: colors.notification + '15', borderColor: colors.notification }]}>
                <Ionicons name="alert-circle" size={16} color={colors.notification} />
                <Text style={[styles.errorText, { color: colors.notification }]}>{error}</Text>
              </View>
            )}

            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: colors.textMuted }]}>ชื่อเล่น / ชื่อเรียก</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder="เช่น เชฟตั้ม, แม่บ้านแก้ม"
                placeholderTextColor={colors.textMuted}
                value={name}
                onChangeText={setName}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: colors.textMuted }]}>อีเมลสำหรับลงทะเบียน</Text>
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

            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: colors.textMuted }]}>รหัสผ่าน</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder="อย่างน้อย 6 ตัวอักษร"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                autoCapitalize="none"
                value={password}
                onChangeText={setPassword}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: colors.textMuted }]}>ยืนยันรหัสผ่าน</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder="กรอกรหัสผ่านอีกครั้ง"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                autoCapitalize="none"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
              />
            </View>

            {/* Privacy Policy Checkbox */}
            <View style={styles.checkboxContainer}>
              <Pressable
                style={[styles.checkbox, { borderColor: colors.text, backgroundColor: acceptPolicy ? colors.tint : 'transparent' }]}
                onPress={() => setAcceptPolicy(!acceptPolicy)}
              >
                {acceptPolicy && <Ionicons name="checkmark" size={14} color="#FFF" />}
              </Pressable>
              <Text style={[styles.checkboxLabel, { color: colors.text }]}>
                ฉันยอมรับ{' '}
                <Text
                  style={[styles.underlineText, { color: colors.tint }]}
                  onPress={() => setShowPolicyModal(true)}
                >
                  เงื่อนไขการใช้งานและนโยบายความเป็นส่วนตัว (Privacy Policy)
                </Text>
              </Text>
            </View>

            {/* Privacy Policy Modal */}
            <Modal
              visible={showPolicyModal}
              transparent
              animationType="fade"
              onRequestClose={() => setShowPolicyModal(false)}
            >
              <View style={styles.modalContainer}>
                <View style={[styles.modalContent, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                  <Text style={[styles.modalTitle, { color: colors.text }]}>นโยบายความเป็นส่วนตัว (Privacy Policy)</Text>
                  
                  <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
                    <Text style={[styles.modalText, { color: colors.text }]}>
                      ยินดีต้อนรับสู่ FridgeMate! เราให้ความสำคัญกับการคุ้มครองข้อมูลส่วนบุคคลของคุณ เพื่อความโปร่งใสและปฏิบัติตามกฎหมายคุ้มครองข้อมูลส่วนบุคคล (PDPA) เราขอชี้แจงรายละเอียดดังนี้:
                    </Text>

                    <Text style={[styles.modalSubtitle, { color: colors.text }]}>1. ข้อมูลที่เราจัดเก็บและประมวลผล</Text>
                    <Text style={[styles.modalText, { color: colors.text }]}>
                      • ข้อมูลวัตถุดิบและรายการอาหารที่คุณบันทึกในตู้เย็น ซึ่งจะซิงค์จากอุปกรณ์ของคุณไปยังบัญชีสมาชิกหลังเข้าสู่ระบบเพื่อให้ข้อมูลของคุณไม่สูญหาย{"\n"}
                      • ข้อมูลประวัติการใช้งานและสูตรอาหารที่บันทึกไว้ในระบบ
                    </Text>

                    <Text style={[styles.modalSubtitle, { color: colors.text }]}>2. การปกป้องการใช้งานระบบ AI (Anonymized IP Hashing)</Text>
                    <Text style={[styles.modalText, { color: colors.text }]}>
                      เพื่อความปลอดภัยและป้องกันการละเมิดโควตาใช้งานระบบ AI Chef (5 ครั้งต่อวัน) ระบบจะสืบค้น IP Address ของคุณมาแปลงเป็นรหัสตัวอักษรชุดยาวผ่านการทำเข้ารหัสข้อมูล (Anonymized IP Hash ด้วย SHA-256) ซึ่ง **ไม่สามารถระบุตัวตนทางกายภาพของคุณได้จริง** และจะนำมาใช้ตรวจสอบความถี่ในการใช้งานระบบ AI เท่านั้น โดยไม่มีการบันทึก IP ตัวเลขจริงของคุณลงในฐานข้อมูล
                    </Text>

                    <Text style={[styles.modalSubtitle, { color: colors.text }]}>3. ระยะเวลาการเก็บรักษาข้อมูล</Text>
                    <Text style={[styles.modalText, { color: colors.text }]}>
                      เราจะเก็บรักษาข้อมูลบัญชีและวัตถุดิบของคุณไว้ตราบเท่าที่คุณยังคงใช้งานแอปพลิเคชันนี้ และคุณสามารถร้องขอให้ลบบัญชีและข้อมูลทั้งหมดของคุณอย่างถาวรผ่านแผงการตั้งค่าในแอปพลิเคชันได้ทันที
                    </Text>
                  </ScrollView>

                  <Pressable
                    style={[styles.modalCloseBtn, { backgroundColor: colors.tint }]}
                    onPress={() => {
                      setAcceptPolicy(true);
                      setShowPolicyModal(false);
                    }}
                  >
                    <Text style={styles.modalCloseBtnText}>ยอมรับและปิดหน้านี้</Text>
                  </Pressable>
                </View>
              </View>
            </Modal>

            <Pressable
              style={[
                styles.registerBtn,
                { backgroundColor: colors.tint, opacity: (acceptPolicy && !loading) ? 1 : 0.5 }
              ]}
              onPress={handleRegister}
              disabled={loading || !acceptPolicy}
            >
              {loading ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <>
                  <Ionicons name="person-add-outline" size={20} color="#FFF" />
                  <Text style={styles.registerBtnText}>สมัครสมาชิก</Text>
                </>
              )}
            </Pressable>
          </View>

          <View style={styles.bottomLinkRow}>
            <Text style={{ color: colors.textMuted, fontSize: 13 }}>มีบัญชีสมาชิกแล้ว? </Text>
            <Link href="/auth/login" asChild>
              <Pressable>
                <Text style={[styles.loginLinkText, { color: colors.tint }]}>เข้าสู่ระบบที่นี่</Text>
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
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 14,
  },
  errorText: {
    fontSize: 12,
    fontWeight: 'bold',
    flex: 1,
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
  registerBtn: {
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
  registerBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  bottomLinkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 20,
  },
  loginLinkText: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 6,
    gap: 10,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderWidth: 1.5,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxLabel: {
    fontSize: 12,
    flex: 1,
    lineHeight: 18,
  },
  underlineText: {
    textDecorationLine: 'underline',
    fontWeight: 'bold',
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(47, 62, 70, 0.6)',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '75%',
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 20,
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 5,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 14,
    textAlign: 'center',
    lineHeight: 22,
  },
  modalScroll: {
    marginVertical: 10,
  },
  modalText: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 12,
  },
  modalSubtitle: {
    fontSize: 13,
    fontWeight: 'bold',
    marginTop: 10,
    marginBottom: 6,
    lineHeight: 18,
  },
  modalCloseBtn: {
    height: 46,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  modalCloseBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
});
