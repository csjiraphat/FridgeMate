import React, { useState, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  Pressable,
  ActivityIndicator,
  useColorScheme,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useFridge } from '@/store/FridgeStore';
import { Colors } from '@/constants/Colors';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

export default function ProfileScreen() {
  const {
    user,
    ingredients,
    recipes,
    updateProfileUser,
    logoutUser,
    adminUsers,
    adminStats,
    banUser,
    deleteUser,
    toggleRecipeActive,
    deleteRecipe
  } = useFridge();

  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();

  // Edit profile state
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Admin Tab State
  const [adminTab, setAdminTab] = useState<'stats' | 'users' | 'recipes'>('stats');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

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

  // Admin Actions with alert confirmation
  const handleBanUser = (targetUserId: string, targetUserName: string, currentBanStatus: boolean) => {
    const actionText = currentBanStatus ? 'ปลดแบน' : 'ระงับการใช้งาน (แบน)';
    Alert.alert(
      'ยืนยันการดำเนินการ',
      `คุณต้องการที่จะ ${actionText} ผู้ใช้ "${targetUserName}" หรือไม่?`,
      [
        { text: 'ยกเลิก', style: 'cancel' },
        {
          text: 'ยืนยัน',
          style: currentBanStatus ? 'default' : 'destructive',
          onPress: async () => {
            setActionLoading(targetUserId);
            try {
              await banUser(targetUserId, !currentBanStatus);
              Alert.alert('สำเร็จ', `${actionText} ผู้ใช้งานเรียบร้อยแล้ว`);
            } catch (err: any) {
              Alert.alert('เกิดข้อผิดพลาด', err.message || 'ไม่สามารถทำรายการได้');
            } finally {
              setActionLoading(null);
            }
          }
        }
      ]
    );
  };

  const handleDeleteUser = (targetUserId: string, targetUserName: string) => {
    Alert.alert(
      'ยืนยันการลบผู้ใช้',
      `คำเตือน: การลบผู้ใช้ "${targetUserName}" จะล้างข้อมูลตู้เย็นและสูตรอาหารของเขาทั้งหมดออกจากฐานข้อมูลอย่างถาวรและไม่สามารถกู้คืนได้ คุณต้องการลบหรือไม่?`,
      [
        { text: 'ยกเลิก', style: 'cancel' },
        {
          text: 'ลบข้อมูลถาวร',
          style: 'destructive',
          onPress: async () => {
            setActionLoading(targetUserId);
            try {
              await deleteUser(targetUserId);
              Alert.alert('สำเร็จ', 'ลบผู้ใช้รายนี้ออกจากระบบสำเร็จแล้ว');
            } catch (err: any) {
              Alert.alert('เกิดข้อผิดพลาด', err.message || 'ไม่สามารถทำรายการได้');
            } finally {
              setActionLoading(null);
            }
          }
        }
      ]
    );
  };

  const handleToggleRecipe = async (recipeId: string, title: string, currentActiveStatus: boolean) => {
    const actionText = currentActiveStatus ? 'ปิดการใช้งานสูตร' : 'เปิดใช้งานสูตร';
    setActionLoading(recipeId);
    try {
      await toggleRecipeActive(recipeId, !currentActiveStatus);
    } catch (err: any) {
      Alert.alert('เกิดข้อผิดพลาด', err.message || 'ไม่สามารถปรับเปลี่ยนสถานะได้');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteRecipe = (recipeId: string, title: string) => {
    Alert.alert(
      'ยืนยันการลบสูตรอาหาร',
      `คุณต้องการที่จะลบสูตรอาหารสากล "${title}" ออกจากฐานข้อมูลส่วนกลางทั้งหมดหรือไม่?`,
      [
        { text: 'ยกเลิก', style: 'cancel' },
        {
          text: 'ลบสูตรอาหาร',
          style: 'destructive',
          onPress: async () => {
            setActionLoading(recipeId);
            try {
              await deleteRecipe(recipeId);
              Alert.alert('สำเร็จ', 'ลบสูตรอาหารเรียบร้อยแล้ว');
            } catch (err: any) {
              Alert.alert('เกิดข้อผิดพลาด', err.message || 'ไม่สามารถทำรายการได้');
            } finally {
              setActionLoading(null);
            }
          }
        }
      ]
    );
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
        {isAdmin && (
          <View style={styles.adminSection}>
            <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 12 }]}>
              แผงควบคุมระบบของผู้ดูแลระบบ 👑
            </Text>

            {/* Admin Segmented Tabs */}
            <View style={[styles.tabContainer, { borderColor: colors.border }]}>
              <Pressable
                style={[styles.tabBtn, adminTab === 'stats' && [styles.tabActiveBtn, { backgroundColor: colors.tint }]]}
                onPress={() => setAdminTab('stats')}
              >
                <Ionicons name="bar-chart" size={16} color={adminTab === 'stats' ? '#FFF' : colors.text} />
                <Text style={[styles.tabBtnText, { color: adminTab === 'stats' ? '#FFF' : colors.text }]}>Dashboard</Text>
              </Pressable>
              <Pressable
                style={[styles.tabBtn, adminTab === 'users' && [styles.tabActiveBtn, { backgroundColor: colors.tint }]]}
                onPress={() => setAdminTab('users')}
              >
                <Ionicons name="people" size={16} color={adminTab === 'users' ? '#FFF' : colors.text} />
                <Text style={[styles.tabBtnText, { color: adminTab === 'users' ? '#FFF' : colors.text }]}>สมาชิก</Text>
              </Pressable>
              <Pressable
                style={[styles.tabBtn, adminTab === 'recipes' && [styles.tabActiveBtn, { backgroundColor: colors.tint }]]}
                onPress={() => setAdminTab('recipes')}
              >
                <Ionicons name="restaurant" size={16} color={adminTab === 'recipes' ? '#FFF' : colors.text} />
                <Text style={[styles.tabBtnText, { color: adminTab === 'recipes' ? '#FFF' : colors.text }]}>สูตรอาหาร</Text>
              </Pressable>
            </View>

            {/* Tab content 1: Dashboard Stats */}
            {adminTab === 'stats' && (
              <View style={styles.statsGrid}>
                <View style={[styles.statCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                  <Ionicons name="people-outline" size={24} color={colors.tint} />
                  <Text style={[styles.statNum, { color: colors.text }]}>{adminStats?.totalUsers ?? 0}</Text>
                  <Text style={[styles.statLabel, { color: colors.textMuted }]}>ผู้ใช้ทั้งหมดในระบบ</Text>
                </View>
                
                <View style={[styles.statCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                  <Ionicons name="basket-outline" size={24} color={colors.tint} />
                  <Text style={[styles.statNum, { color: colors.text }]}>{adminStats?.totalIngredients ?? 0}</Text>
                  <Text style={[styles.statLabel, { color: colors.textMuted }]}>วัตถุดิบสะสมรวม</Text>
                </View>

                <View style={[styles.statusCard, { backgroundColor: colors.cardBackground, borderColor: colors.border, minWidth: '95%' }]}>
                  <Ionicons name="shield-checkmark" size={20} color={colors.status.fresh} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.statusTitle, { color: colors.text }]}>เซิร์ฟเวอร์ควบคุมระบบปกติ (Online)</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                      กำลังเฝ้าสังเกตการณ์ผ่าน PostgreSQL Database พอร์ต 5000
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* Tab content 2: Users Moderation List */}
            {adminTab === 'users' && (
              <View style={styles.listContainer}>
                {adminUsers.length === 0 ? (
                  <Text style={[styles.emptyListText, { color: colors.textMuted }]}>ไม่พบผู้ใช้งานรายอื่นในระบบ</Text>
                ) : (
                  adminUsers.map((item) => (
                    <View key={item.id} style={[styles.adminListItem, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={[styles.listItemTitle, { color: colors.text }]}>{item.name}</Text>
                          {item.is_banned && (
                            <View style={[styles.statusBadge, { backgroundColor: colors.notification }]}>
                              <Text style={styles.statusBadgeText}>ถูกแบน</Text>
                            </View>
                          )}
                        </View>
                        <Text style={[styles.listItemSub, { color: colors.textMuted }]}>{item.email}</Text>
                      </View>

                      {/* Action buttons */}
                      <View style={styles.listActionRow}>
                        {actionLoading === item.id ? (
                          <ActivityIndicator color={colors.tint} size="small" />
                        ) : (
                          <>
                            <Pressable
                              style={[
                                styles.actionBtn, 
                                { backgroundColor: item.is_banned ? colors.status.fresh : colors.notification }
                              ]}
                              onPress={() => handleBanUser(item.id, item.name, item.is_banned)}
                            >
                              <Ionicons name={item.is_banned ? 'checkmark-circle' : 'ban'} size={14} color="#FFF" />
                              <Text style={styles.actionBtnText}>{item.is_banned ? 'ปลดแบน' : 'แบน'}</Text>
                            </Pressable>

                            <Pressable
                              style={[styles.actionBtn, { backgroundColor: '#4A5759' }]}
                              onPress={() => handleDeleteUser(item.id, item.name)}
                            >
                              <Ionicons name="trash-outline" size={14} color="#FFF" />
                              <Text style={styles.actionBtnText}>ลบ</Text>
                            </Pressable>
                          </>
                        )}
                      </View>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* Tab content 3: Recipes Moderation List */}
            {adminTab === 'recipes' && (
              <View style={styles.listContainer}>
                {recipes.length === 0 ? (
                  <Text style={[styles.emptyListText, { color: colors.textMuted }]}>ไม่มีสูตรอาหารในระบบ</Text>
                ) : (
                  recipes.map((item) => (
                    <View key={item.id} style={[styles.adminListItem, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={[styles.listItemTitle, { color: colors.text }]} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <View style={[styles.statusBadge, { backgroundColor: item.is_global ? colors.tint : '#8FADB0' }]}>
                            <Text style={styles.statusBadgeText}>{item.is_global ? 'ส่วนกลาง' : 'ส่วนตัว'}</Text>
                          </View>
                        </View>
                        <Text style={[styles.listItemSub, { color: colors.textMuted }]}>
                          ระดับ: {item.difficulty} | เวลา: {item.prep_time}
                        </Text>
                      </View>

                      {/* Action buttons */}
                      <View style={styles.listActionRow}>
                        {actionLoading === item.id ? (
                          <ActivityIndicator color={colors.tint} size="small" />
                        ) : (
                          <>
                            {/* Toggle Switch simulation */}
                            <Pressable
                              style={[
                                styles.actionBtn, 
                                { backgroundColor: item.is_active ? colors.status.fresh : colors.textMuted }
                              ]}
                              onPress={() => handleToggleRecipe(item.id, item.title, item.is_active)}
                            >
                              <Ionicons name={item.is_active ? 'eye-outline' : 'eye-off-outline'} size={14} color="#FFF" />
                              <Text style={styles.actionBtnText}>{item.is_active ? 'เปิดอยู่' : 'ปิดอยู่'}</Text>
                            </Pressable>

                            <Pressable
                              style={[styles.actionBtn, { backgroundColor: colors.notification }]}
                              onPress={() => handleDeleteRecipe(item.id, item.title)}
                            >
                              <Ionicons name="trash-outline" size={14} color="#FFF" />
                              <Text style={styles.actionBtnText}>ลบ</Text>
                            </Pressable>
                          </>
                        )}
                      </View>
                    </View>
                  ))
                )}
              </View>
            )}
          </View>
        )}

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
