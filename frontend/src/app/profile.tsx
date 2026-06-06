import { Colors } from '@/constants/Colors';
import { useFridge } from '@/store/FridgeStore';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

export default function ProfileScreen() {
  const {
    user,
    ingredients,
    recipes,
    updateProfileUser,
    logoutUser
  } = useFridge();

  const colorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();

  // Edit profile state
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // 1. Calculate stats (for normal users)
  const totalIngredients = ingredients.length;

  const expiringSoonCount = useMemo(() => {
    return ingredients.filter(i => i.days_left !== undefined && i.days_left <= 3).length;
  }, [ingredients]);

  const favoriteRecipesCount = useMemo(() => {
    return recipes.filter(r => r.is_favorite).length;
  }, [recipes]);

  if (!user) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
        <Ionicons name="person-circle-outline" size={64} color={colors.textMuted} />
        <Text style={[styles.title, { color: colors.text, marginTop: 12 }]}>คุณยังไม่ได้เข้าสู่ระบบ</Text>
        <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: 4, textAlign: 'center', paddingHorizontal: 40 }}>
          กรุณาเข้าสู่ระบบเพื่อใช้งานระบบซิงก์ข้อมูลฐานข้อมูล PostgreSQL และปลดล็อกฟังก์ชันสมาชิก
        </Text>
        <Pressable
          style={[styles.primaryBtn, { backgroundColor: colors.tint, marginTop: 24, paddingHorizontal: 30 }]}
          onPress={() => router.push('/auth/login')}
        >
          <Text style={{ color: '#FFF', fontWeight: 'bold' }}>ไปหน้าเข้าสู่ระบบ</Text>
        </Pressable>
      </View>
    );
  }

  const handleUpdateProfile = async () => {
    if (!name.trim() || !email.trim()) {
      setError('กรุณากรอกข้อมูลให้ครบถ้วน');
      return;
    }
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      await updateProfileUser(email, name);
      setSuccess('อัปเดตข้อมูลส่วนตัวสำเร็จแล้ว');
      setIsEditing(false);
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถแก้ไขโปรไฟล์ได้');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logoutUser();
    router.replace('/(tabs)');
  };

  const isAdmin = user.role === 'admin';

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        {/* Profile Card Header */}
        <View style={[styles.profileCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
          <View style={styles.avatarRow}>
            <View style={[styles.avatarCircle, { backgroundColor: colors.border }]}>
              <Text style={{ fontSize: 32 }}>{isAdmin ? '👑' : '👨‍🍳'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.nameBadgeRow}>
                <Text style={[styles.profileName, { color: colors.text }]}>{user.name}</Text>
                {isAdmin && (
                  <View style={[styles.roleBadge, { backgroundColor: colors.tint }]}>
                    <Text style={styles.roleBadgeText}>ADMIN</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.profileEmail, { color: colors.textMuted }]}>{user.email}</Text>
            </View>
            <Pressable
              onPress={() => setIsEditing(!isEditing)}
              style={[styles.editCircleBtn, { backgroundColor: colors.border }]}
            >
              <Ionicons name={isEditing ? 'close' : 'pencil'} size={18} color={colors.text} />
            </Pressable>
          </View>

          {/* Inline Editor for Name/Email */}
          {isEditing && (
            <View style={styles.editorContainer}>
              {error && <Text style={[styles.errorText, { color: colors.notification }]}>{error}</Text>}
              <View style={styles.formGroup}>
                <Text style={[styles.label, { color: colors.textMuted }]}>ชื่อสมาชิก</Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                  value={name}
                  onChangeText={setName}
                />
              </View>
              <View style={styles.formGroup}>
                <Text style={[styles.label, { color: colors.textMuted }]}>อีเมลติดต่อ</Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>
              <Pressable
                style={[styles.primaryBtn, { backgroundColor: colors.tint }]}
                onPress={handleUpdateProfile}
                disabled={loading}
              >
                {loading ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.btnText}>บันทึกข้อมูลส่วนตัว</Text>}
              </Pressable>
            </View>
          )}

          {success && <Text style={[styles.successText, { color: colors.status.fresh }]}>{success}</Text>}
        </View>

        {/* --- NORMAL USER INTERFACE --- */}
        {!isAdmin && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>สถิติตู้เย็นของฉัน</Text>

            <View style={styles.statsGrid}>
              <View style={[styles.statCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                <Ionicons name="basket-outline" size={24} color={colors.tint} />
                <Text style={[styles.statNum, { color: colors.text }]}>{totalIngredients}</Text>
                <Text style={[styles.statLabel, { color: colors.textMuted }]}>วัตถุดิบทั้งหมด</Text>
              </View>

              <View style={[styles.statCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                <Ionicons name="warning-outline" size={24} color={colors.notification} />
                <Text style={[styles.statNum, { color: colors.text }]}>{expiringSoonCount}</Text>
                <Text style={[styles.statLabel, { color: colors.textMuted }]}>ของใกล้หมดอายุ</Text>
              </View>

              <View style={[styles.statCard, { backgroundColor: colors.cardBackground, borderColor: colors.border, minWidth: '95%' }]}>
                <Ionicons name="heart-outline" size={24} color={colors.notification} />
                <Text style={[styles.statNum, { color: colors.text }]}>{favoriteRecipesCount}</Text>
                <Text style={[styles.statLabel, { color: colors.textMuted }]}>สูตรอาหารที่ชอบ</Text>
              </View>
            </View>

            <View style={[styles.statusCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
              <Ionicons name="cloud-done-outline" size={20} color={colors.status.fresh} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.statusTitle, { color: colors.text }]}>เชื่อมต่อกับระบบคลาวด์แล้ว ☁️</Text>
                <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                  ข้อมูลของคุณกำลังถูกจัดเก็บอย่างปลอดภัยใน PostgreSQL Database
                </Text>
              </View>
            </View>
          </>
        )}

        {/* --- ADMIN MODERATION PANEL --- */}


        {/* Logout Button */}
        <Pressable
          style={[styles.logoutBtn, { borderColor: colors.notification }]}
          onPress={handleLogout}
        >
          <Ionicons name="log-out-outline" size={20} color={colors.notification} />
          <Text style={[styles.logoutText, { color: colors.notification }]}>ออกจากระบบ (Logout)</Text>
        </Pressable>

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContainer: {
    padding: 20,
    gap: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  profileCard: {
    borderWidth: 1.5,
    borderTopLeftRadius: 24,
    borderBottomRightRadius: 24,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 4,
    padding: 18,
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.03,
    shadowRadius: 12,
    elevation: 2,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  avatarCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  roleBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  roleBadgeText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: 'bold',
  },
  profileName: {
    fontSize: 18,
    fontWeight: 'bold',
    letterSpacing: -0.2,
  },
  profileEmail: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  editCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  editorContainer: {
    marginTop: 20,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: '#EBE7DF',
    paddingTop: 16,
  },
  formGroup: {
    gap: 6,
  },
  label: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  input: {
    height: 42,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    backgroundColor: '#FFF',
  },
  primaryBtn: {
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  errorText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  successText: {
    fontSize: 12,
    fontWeight: 'bold',
    marginTop: 10,
    textAlign: 'center',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    letterSpacing: -0.2,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    gap: 4,
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 6,
    elevation: 1,
  },
  statNum: {
    fontSize: 22,
    fontWeight: '900',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 14,
  },
  statusTitle: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  adminSection: {
    gap: 12,
    marginTop: 10,
  },
  tabContainer: {
    flexDirection: 'row',
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 4,
    backgroundColor: '#FFF',
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  tabActiveBtn: {
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  listContainer: {
    gap: 10,
    marginTop: 6,
  },
  emptyListText: {
    textAlign: 'center',
    fontSize: 12,
    paddingVertical: 20,
  },
  adminListItem: {
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  listItemTitle: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  listItemSub: {
    fontSize: 11,
  },
  statusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statusBadgeText: {
    color: '#FFF',
    fontSize: 8,
    fontWeight: 'bold',
  },
  listActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  actionBtnText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  logoutBtn: {
    height: 48,
    borderRadius: 16,
    borderWidth: 1.5,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 20,
    backgroundColor: 'transparent',
  },
  logoutText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
});
