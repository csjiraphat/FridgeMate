import { Colors } from '@/constants/Colors';
import { useFridge } from '@/store/FridgeStore';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';

// Scanning presets matching backend mappings
const QR_PRESETS = [
  { code: 'qr-milk-123', label: '🥛 นมสดพาสเจอร์ไรส์', brand: 'เมจิ' },
  { code: 'qr-salmon-456', label: '🐟 แซลมอนนอร์เวย์', brand: 'ตราซีเฟรช' },
  { code: 'qr-cheese-789', label: '🧀 เชดดาร์ชีสแผ่น', brand: 'Allowrie' },
  { code: 'qr-chicken-012', label: '🍗 อกไก่สดอนามัย', brand: 'S-Pure' },
  { code: 'qr-broccoli-345', label: '🥦 บล็อคโคลี่ออร์แกนิก', brand: 'ดอยคำ' },
];

export default function ScanScreen() {
  const { qrLookup, addIngredient } = useFridge();
  const colorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();

  // Scanning states
  const [isScanning, setIsScanning] = useState(true);
  const [scannedResult, setScannedResult] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Scanned item editor states
  const [editName, setEditName] = useState('');
  const [editQty, setEditQty] = useState('1');
  const [editUnit, setEditUnit] = useState('ชิ้น');
  const [editExpiryDate, setEditExpiryDate] = useState('');
  const [editCategory, setEditCategory] = useState('');

  // Scanner laser line animation
  const scanLineAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isScanning) {
      // Loop laser line animation
      Animated.loop(
        Animated.sequence([
          Animated.timing(scanLineAnim, {
            toValue: 1,
            duration: 2500,
            useNativeDriver: true,
          }),
          Animated.timing(scanLineAnim, {
            toValue: 0,
            duration: 2500,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      scanLineAnim.setValue(0);
    }
  }, [isScanning, scanLineAnim]);

  // Translate laser line value to height interpolation
  const laserTranslateY = scanLineAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 220], // Moves within the scanning frame
  });

  const handleSimulateScan = async (code: string) => {
    setIsLoading(true);
    setErrorMsg(null);
    setIsScanning(false);

    try {
      // Query backend to resolve QR package details
      const result = await qrLookup(code);
      setScannedResult(result);

      // Load details into editor
      setEditName(result.name);
      setEditQty(result.quantity.toString());
      setEditUnit(result.unit);
      setEditCategory(result.category);
      setEditExpiryDate(result.expiryDate);
    } catch (err: any) {
      setErrorMsg(err.message || 'เกิดข้อผิดพลาดในการอ่านข้อมูล QR Code');
      setIsScanning(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveScannedItem = async () => {
    if (!editName.trim() || !editExpiryDate) return;
    setIsLoading(true);

    try {
      await addIngredient({
        name: editName,
        category: editCategory,
        quantity: parseFloat(editQty) || 1,
        unit: editUnit,
        expiryDate: editExpiryDate,
      });

      // Clear scanned state
      setScannedResult(null);
      setIsScanning(true);

      // Redirect to Inventory list tab
      router.push('/(tabs)');
    } catch (err) {
      setErrorMsg('ไม่สามารถบันทึกวัตถุดิบลงตู้เย็นได้');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancelScan = () => {
    setScannedResult(null);
    setErrorMsg(null);
    setIsScanning(true);
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.container}>
        {isScanning ? (
          // 1. Scanner UI View (Organic Modern Camera Viewport Emulation)
          <View style={styles.scannerContainer}>
            <Text style={[styles.scanTitle, { color: colors.text }]}>จัดกล้องสแกน QR บนบรรจุภัณฑ์</Text>
            <Text style={[styles.scanSubtitle, { color: colors.textMuted }]}>
              ระบบจะดึงชื่อวัตถุดิบและคำนวณวันหมดอายุอัตโนมัติ
            </Text>

            {/* Simulated Camera Window */}
            <View style={[styles.viewFinder, { borderColor: colors.text }]}>
              {/* Circular organic lens vignette overlay */}
              <View style={[styles.cornerMarker, styles.topLeft, { borderColor: colors.tint }]} />
              <View style={[styles.cornerMarker, styles.topRight, { borderColor: colors.tint }]} />
              <View style={[styles.cornerMarker, styles.bottomLeft, { borderColor: colors.tint }]} />
              <View style={[styles.cornerMarker, styles.bottomRight, { borderColor: colors.tint }]} />

              {/* Scanning Laser Line */}
              <Animated.View
                style={[
                  styles.laserLine,
                  {
                    backgroundColor: colors.notification,
                    transform: [{ translateY: laserTranslateY }],
                  },
                ]}
              />

              <View style={styles.simulatedCameraBackground}>
                <Ionicons name="camera-outline" size={60} color={colors.border} />
                <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 8 }}>
                  โหมดกล้องจำลองระดับพรีเมียม
                </Text>
              </View>
            </View>

            {/* Preset Triggers for Simulating QR codes */}
            <View style={styles.presetsWrapper}>
              <Text style={[styles.presetHeader, { color: colors.text }]}>เลือกบรรจุภัณฑ์จำลองเพื่อสแกน:</Text>
              <View style={styles.presetsList}>
                {QR_PRESETS.map((preset) => (
                  <Pressable
                    key={preset.code}
                    style={[styles.presetBtn, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                    onPress={() => handleSimulateScan(preset.code)}
                  >
                    <Text style={[styles.presetBtnLabel, { color: colors.text }]}>{preset.label}</Text>
                    <Text style={[styles.presetBtnBrand, { color: colors.textMuted }]}>{preset.brand}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        ) : (
          // 2. Scanned Details Editor UI View (Earthy Pop-up Dialog Style)
          <View style={styles.resultContainer}>
            {isLoading ? (
              <View style={styles.loadingWrapper}>
                <ActivityIndicator size="large" color={colors.tint} />
                <Text style={{ color: colors.textMuted, marginTop: 10 }}>กำลังวิเคราะห์ข้อมูล QR Code...</Text>
              </View>
            ) : errorMsg ? (
              <View style={styles.errorWrapper}>
                <Ionicons name="alert-circle-outline" size={48} color={colors.notification} />
                <Text style={[styles.errorTitle, { color: colors.text }]}>เกิดข้อผิดพลาด</Text>
                <Text style={{ color: colors.textMuted, textAlign: 'center', marginBottom: 20 }}>{errorMsg}</Text>
                <Pressable style={[styles.primaryBtn, { backgroundColor: colors.text }]} onPress={handleCancelScan}>
                  <Text style={styles.btnText}>ลองใหม่อีกครั้ง</Text>
                </Pressable>
              </View>
            ) : (
              // Scanned Success Details Editor Card
              <View style={[styles.resultCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                <View style={styles.successHeader}>
                  <View style={[styles.iconCircle, { backgroundColor: colors.status.fresh + '20' }]}>
                    <Ionicons name="checkmark-circle" size={32} color={colors.status.fresh} />
                  </View>
                  <Text style={[styles.successTitle, { color: colors.text }]}>สแกนบาร์โค้ดสำเร็จ!</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 13 }}>ตรวจสอบข้อมูลก่อนนำเข้าตู้เย็น</Text>
                </View>

                {/* Scanned product details editable fields */}
                <View style={styles.formContainer}>
                  <View style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>ชื่อวัตถุดิบ</Text>
                    <TextInput
                      style={[styles.fieldInput, { color: colors.text, borderColor: colors.border }]}
                      value={editName}
                      onChangeText={setEditName}
                    />
                  </View>

                  <View style={styles.formSplitRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>ปริมาณ</Text>
                      <TextInput
                        style={[styles.fieldInput, { color: colors.text, borderColor: colors.border }]}
                        keyboardType="numeric"
                        value={editQty}
                        onChangeText={setEditQty}
                      />
                    </View>
                    <View style={{ flex: 1.2 }}>
                      <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>หน่วยนับ</Text>
                      <TextInput
                        style={[styles.fieldInput, { color: colors.text, borderColor: colors.border }]}
                        value={editUnit}
                        onChangeText={setEditUnit}
                      />
                    </View>
                  </View>

                  <View style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>วันหมดอายุ (อัตโนมัติจาก QR)</Text>
                    <TextInput
                      style={[styles.fieldInput, { color: colors.text, borderColor: colors.border }]}
                      placeholder="YYYY-MM-DD"
                      value={editExpiryDate}
                      onChangeText={setEditExpiryDate}
                    />
                  </View>
                </View>

                <View style={styles.actionButtons}>
                  <Pressable
                    style={[styles.secondaryBtn, { borderColor: colors.border }]}
                    onPress={handleCancelScan}
                  >
                    <Text style={[styles.btnText, { color: colors.text }]}>สแกนใหม่</Text>
                  </Pressable>

                  <Pressable
                    style={[styles.primaryBtn, { backgroundColor: colors.tint }]}
                    onPress={handleSaveScannedItem}
                  >
                    <Ionicons name="basket-outline" size={18} color="#FFF" style={{ marginRight: 6 }} />
                    <Text style={[styles.btnText, { color: '#FFF' }]}>บันทึกเข้าตู้เย็น</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
  },
  scannerContainer: {
    alignItems: 'center',
  },
  scanTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 4,
    textAlign: 'center',
  },
  scanSubtitle: {
    fontSize: 13,
    marginBottom: 24,
    textAlign: 'center',
  },
  viewFinder: {
    width: 250,
    height: 250,
    borderWidth: 1.5,
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF',
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.05,
    shadowRadius: 15,
    elevation: 3,
  },
  cornerMarker: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderWidth: 4,
  },
  topLeft: {
    top: 10,
    left: 10,
    borderBottomWidth: 0,
    borderRightWidth: 0,
  },
  topRight: {
    top: 10,
    right: 10,
    borderBottomWidth: 0,
    borderLeftWidth: 0,
  },
  bottomLeft: {
    bottom: 10,
    left: 10,
    borderTopWidth: 0,
    borderRightWidth: 0,
  },
  bottomRight: {
    bottom: 10,
    right: 10,
    borderTopWidth: 0,
    borderLeftWidth: 0,
  },
  laserLine: {
    position: 'absolute',
    top: 15,
    left: 10,
    right: 10,
    height: 2.5,
    borderRadius: 2,
    shadowColor: '#E07A5F',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 4,
    zIndex: 10,
  },
  simulatedCameraBackground: {
    alignItems: 'center',
    opacity: 0.35,
  },
  presetsWrapper: {
    marginTop: 30,
    width: '100%',
  },
  presetHeader: {
    fontSize: 13,
    fontWeight: 'bold',
    marginBottom: 10,
    paddingLeft: 4,
  },
  presetsList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetBtn: {
    flex: 1,
    minWidth: '45%',
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 6,
    elevation: 1,
  },
  presetBtnLabel: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  presetBtnBrand: {
    fontSize: 10,
    marginTop: 2,
  },
  resultContainer: {
    width: '100%',
    alignItems: 'center',
  },
  loadingWrapper: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  errorWrapper: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginVertical: 10,
  },
  resultCard: {
    width: '100%',
    borderWidth: 1.5,
    borderRadius: 24,
    padding: 20,
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.05,
    shadowRadius: 20,
    elevation: 4,
  },
  successHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  formContainer: {
    gap: 12,
    marginBottom: 24,
  },
  fieldRow: {
    gap: 4,
  },
  formSplitRow: {
    flexDirection: 'row',
    gap: 12,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  fieldInput: {
    height: 42,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    backgroundColor: '#FFF',
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    height: 46,
    borderWidth: 1.5,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryBtn: {
    flex: 1.5,
    height: 46,
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
});
