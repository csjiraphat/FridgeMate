import { Colors } from '@/constants/Colors';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
  ScrollView,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useIngredientScanner } from '@/hooks/useIngredientScanner';
import { QR_PRESETS, SCAN_FORMATS, SCAN_LOGIN_NOTICE } from '@/constants/Scanner';
import { useFridge } from '@/store/FridgeStore';
import { LoginRequiredNotice } from '@/components/common/LoginRequiredNotice';
import { CATEGORY_MAP } from '@/components/fridge/CategorySelector';

export default function ScanScreen() {
  const { user } = useFridge();
  const router = useRouter();
  const colorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';

  if (!user) {
    return (
      <LoginRequiredNotice
        {...SCAN_LOGIN_NOTICE}
        colors={Colors[colorScheme]}
        onLogin={() => router.push('/auth/login')}
      />
    );
  }

  return <MemberScanScreen key={user.id} />;
}

function MemberScanScreen() {
  const colorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = Colors[colorScheme];
  const [permission, requestPermission] = useCameraPermissions();
  const [isFocused, setIsFocused] = useState(false);
  const scanner = useIngredientScanner();
  const {
    isScanning, scannedResult, isLoading, errorMsg, isManualMode,
    editName, setEditName, editQty, setEditQty, editUnit, setEditUnit,
    editExpiryDate, setEditExpiryDate, editCategory, setEditCategory,
    manualBarcodeInput, setManualBarcodeInput, isBarcodeSearching,
    handleBarcodeScanned, handleChooseImage, handleSaveScannedItem,
    handleCancelScan, handleManualEntry,
  } = scanner;
  const scanLineAnim = useRef(new Animated.Value(0)).current;

  useFocusEffect(useCallback(() => {
    setIsFocused(true);
    return () => setIsFocused(false);
  }, []));

  useEffect(() => {
    if (isScanning && isFocused && permission?.granted) {
      // Loop laser line animation
      const animation = Animated.loop(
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
      );
      animation.start();
      return () => animation.stop();
    } else {
      scanLineAnim.setValue(0);
    }
  }, [isScanning, isFocused, scanLineAnim, permission?.granted]);

  // Translate laser line value to height interpolation
  const laserTranslateY = scanLineAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 220], // Moves within the scanning frame
  });

  // Custom Premium Camera Permission Request Screen
  if (!permission && isScanning) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.tint} />
        <Text style={[styles.loadingText, { color: colors.textMuted }]}>กำลังเริ่มใช้งานกล้อง...</Text>
      </View>
    );
  }

  if (!permission?.granted && isScanning) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: colors.background, padding: 24 }]}>
        <View style={[styles.permissionCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
          <View style={[styles.iconCircle, { backgroundColor: colors.tint + '15' }]}>
            <Ionicons name="camera-outline" size={40} color={colors.tint} />
          </View>
          <Text style={[styles.permissionTitle, { color: colors.text }]}>ต้องการสิทธิ์เข้าถึงกล้องถ่ายภาพ</Text>
          <Text style={[styles.permissionSubtitle, { color: colors.textMuted }]}>
            FridgeMate จำเป็นต้องเข้าใช้งานกล้องเพื่อทำการสแกนบาร์โค้ดสากล (EAN/UPC) หรือ QR Code บนบรรจุภัณฑ์สินค้า เพื่อค้นหาข้อมูลสินค้า กรุณาตรวจวันหมดอายุจริงบนบรรจุภัณฑ์
          </Text>
          <Pressable style={[styles.primaryBtn, { backgroundColor: colors.tint, marginTop: 24, flex: 0, alignSelf: 'stretch' }]} onPress={() => permission?.canAskAgain ? requestPermission() : Linking.openSettings()}>
            <Text style={[styles.btnText, { color: '#FFF' }]}>{permission?.canAskAgain ? 'อนุญาตการเข้าใช้งานกล้อง' : 'เปิดการตั้งค่าสิทธิ์กล้อง'}</Text>
          </Pressable>

          <Pressable
            style={[
              styles.secondaryBtn,
              {
                borderColor: colors.tint,
                marginTop: 10,
                alignSelf: 'stretch',
                flexDirection: 'row',
                gap: 8,
                flex: 0,
              },
            ]}
            onPress={handleChooseImage}
          >
            <Ionicons name="images-outline" size={18} color={colors.tint} />
            <Text style={[styles.btnText, { color: colors.tint }]}>เลือกสแกนจากคลังภาพแทน</Text>
          </Pressable>
          <Pressable style={[styles.secondaryBtn, { borderColor: colors.border, marginTop: 10, flex: 0 }]} onPress={handleManualEntry}>
            <Text style={[styles.btnText, { color: colors.text }]}>พิมพ์บาร์โค้ดหรือเพิ่มสินค้าเอง</Text>
          </Pressable>
        </View>

        {/* Fallback mockup trigger even without camera permissions (for simulators/web development) */}
        {__DEV__ && <View style={styles.permissionFallbackPresets}>
          <Text style={[styles.presetHeader, { color: colors.text, textAlign: 'center' }]}>หรือทดสอบด้วยการสแกนจำลอง:</Text>
          <View style={styles.presetsList}>
            {QR_PRESETS.map((preset) => (
              <Pressable
                key={preset.code}
                style={[styles.presetBtn, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                onPress={() => handleBarcodeScanned({ type: 'simulated', data: preset.code })}
              >
                <Text style={[styles.presetBtnLabel, { color: colors.text }]}>{preset.label}</Text>
                <Text style={[styles.presetBtnBrand, { color: colors.textMuted }]}>{preset.brand}</Text>
              </Pressable>
            ))}
          </View>
        </View>}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scrollContainer} keyboardShouldPersistTaps="handled">
        <View style={styles.container}>
          {isScanning ? (
            // 1. Live Camera Scanner View Port
            <View style={styles.scannerContainer}>
              <Text style={[styles.scanTitle, { color: colors.text }]}>สแกนบาร์โค้ดสากล หรือ QR Code</Text>
              <Text style={[styles.scanSubtitle, { color: colors.textMuted }]}>
                จัดรหัสให้อยู่ในกรอบ แล้วตรวจข้อมูลสินค้าและวันหมดอายุก่อนบันทึก
              </Text>

              {/* ViewFinder Camera Overlay */}
              <View style={[styles.viewFinder, { borderColor: colors.text }]}>
                {isFocused && <CameraView
                  style={StyleSheet.absoluteFill}
                  barcodeScannerSettings={{
                    barcodeTypes: SCAN_FORMATS,
                  }}
                  onBarcodeScanned={handleBarcodeScanned}
                  facing="back"
                  onMountError={() => handleManualEntry('ไม่สามารถเปิดกล้องได้ กรุณาเลือกรูปภาพหรือพิมพ์บาร์โค้ด')}
                />}

                {/* Corners Overlay */}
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
              </View>

              {/* Gallery Scan Button */}
              <Pressable
                style={[
                  styles.galleryBtn,
                  {
                    backgroundColor: colors.cardBackground,
                    borderColor: colors.tint,
                  },
                ]}
                onPress={handleChooseImage}
              >
                <Ionicons name="images-outline" size={18} color={colors.tint} />
                <Text style={[styles.galleryBtnText, { color: colors.tint }]}>สแกน QR Code / บาร์โค้ดจากคลังภาพ</Text>
              </Pressable>

              <Pressable style={[styles.galleryBtn, { borderColor: colors.border }]} onPress={handleManualEntry}>
                <Ionicons name="keypad-outline" size={18} color={colors.tint} />
                <Text style={[styles.galleryBtnText, { color: colors.tint }]}>พิมพ์บาร์โค้ดหรือเพิ่มสินค้าเอง</Text>
              </Pressable>

              {/* Preset Triggers for Simulating QR codes */}
              {__DEV__ && <View style={styles.presetsWrapper}>
                <Text style={[styles.presetHeader, { color: colors.text }]}>เลือกบรรจุภัณฑ์จำลองเพื่อสแกน (สำหรับทดสอบ):</Text>
                <View style={styles.presetsList}>
                  {QR_PRESETS.map((preset) => (
                    <Pressable
                      key={preset.code}
                      style={[styles.presetBtn, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                      onPress={() => handleBarcodeScanned({ type: 'simulated', data: preset.code })}
                    >
                      <Text style={[styles.presetBtnLabel, { color: colors.text }]}>{preset.label}</Text>
                      <Text style={[styles.presetBtnBrand, { color: colors.textMuted }]}>{preset.brand}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>}
            </View>
          ) : (
            // 2. Scanned Details Editor UI View
            <View style={styles.resultContainer}>
              {isLoading ? (
                <View style={styles.loadingWrapper}>
                  <ActivityIndicator size="large" color={colors.tint} />
                </View>
              ) : scannedResult?.isError ? (
                // Scanned Error View Card (Gallery Scanner Failed)
                <View style={[styles.resultCard, { backgroundColor: colors.cardBackground, borderColor: colors.border, alignItems: 'center' }]}>
                  <View style={[styles.iconCircle, { backgroundColor: colors.notification + '15' }]}>
                    <Ionicons name="alert-circle-outline" size={32} color={colors.notification} />
                  </View>
                  <Text style={[styles.successTitle, { color: colors.text, marginBottom: 8 }]}>สแกนรูปภาพไม่สำเร็จ</Text>
                  <Text style={{ color: colors.textMuted, textAlign: 'center', marginBottom: 24, fontSize: 13, lineHeight: 18, paddingHorizontal: 10 }}>
                    {errorMsg}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 10, width: '100%' }}>
                    <Pressable
                      style={[styles.secondaryBtn, { borderColor: colors.border }]}
                      onPress={handleCancelScan}
                    >
                      <Text style={[styles.btnText, { color: colors.text }]}>สลับไปที่กล้อง</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.primaryBtn, { backgroundColor: colors.tint, flex: 1.2 }]}
                      onPress={handleChooseImage}
                    >
                      <Ionicons name="images-outline" size={16} color="#FFF" style={{ marginRight: 6 }} />
                      <Text style={[styles.btnText, { color: '#FFF' }]}>เลือกรูปภาพใหม่</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                // Scanned Success Details Editor Card
                <View style={[styles.resultCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                  
                  {/* Status header (Success / Unknown Fallback) */}
                  <View style={styles.successHeader}>
                    {isManualMode ? (
                      <View style={[styles.iconCircle, { backgroundColor: colors.notification + '15' }]}>
                        <Ionicons name="help-circle" size={32} color={colors.notification} />
                      </View>
                    ) : (
                      <View style={[styles.iconCircle, { backgroundColor: colors.status.fresh + '20' }]}>
                        <Ionicons name="checkmark-circle" size={32} color={colors.status.fresh} />
                      </View>
                    )}
                    <Text style={[styles.successTitle, { color: colors.text }]}>
                      {isManualMode ? 'ป้อนข้อมูลวัตถุดิบใหม่' : 'สแกนวัตถุดิบสำเร็จ!'}
                    </Text>
                    <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center', marginTop: 4 }}>
                      {isManualMode 
                        ? 'กรอกตัวเลขบาร์โค้ด หรือพิมพ์ชื่อสินค้าด้วยตนเองก็ได้'
                        : 'ดึงข้อมูลสำเร็จ กรุณาตรวจสอบข้อมูลก่อนบันทึกลงตู้เย็น'}
                    </Text>
                  </View>

                  {/* Manual Barcode Lookup — user types the number printed under the bars */}
                  {isManualMode && (
                    <View style={[{ backgroundColor: colors.background, borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: colors.border }]}>
                      <Text style={[styles.fieldLabel, { color: colors.textMuted, marginBottom: 6 }]}>พิมพ์ตัวเลขบาร์โค้ดใต้แถบเพื่อค้นหาสินค้า</Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TextInput
                          style={[styles.fieldInput, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.background, letterSpacing: 1.5 }]}
                          value={manualBarcodeInput}
                          onChangeText={(text) => setManualBarcodeInput(text.replace(/\D/g, ''))}
                          placeholder="พิมพ์เลขบาร์โค้ด 8-13 หลัก"
                          keyboardType="numeric"
                          maxLength={14}
                        />
                        <Pressable
                          style={[styles.primaryBtn, { 
                            backgroundColor: manualBarcodeInput.replace(/\s/g, '').length >= 8 ? colors.tint : colors.border,
                            paddingHorizontal: 14,
                            flex: 0,
                          }]}
                          disabled={isBarcodeSearching || manualBarcodeInput.replace(/\s/g, '').length < 8}
                          onPress={() => handleBarcodeScanned({ type: 'manual_barcode', data: manualBarcodeInput })}
                        >
                          {isBarcodeSearching
                            ? <ActivityIndicator size="small" color="#FFF" />
                            : <Text style={[styles.btnText, { color: '#FFF' }]}>ค้นหา</Text>
                          }
                        </Pressable>
                      </View>
                    </View>
                  )}

                  {/* Scanned product details editable fields */}
                  <View style={styles.formContainer}>
                     <View style={styles.fieldRow}>
                      <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>ชื่อวัตถุดิบ</Text>
                      <TextInput
                        style={[styles.fieldInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
                        value={editName}
                        onChangeText={setEditName}
                        placeholder={isManualMode ? "กรุณากรอกชื่อสินค้า เช่น นมจืด, หมูสามชั้น" : "ชื่อวัตถุดิบ"}
                        autoFocus={isManualMode}
                      />
                    </View>

                    {/* Category Selection Grid/Chips */}
                    <View style={styles.fieldRow}>
                      <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>หมวดหมู่อาหาร</Text>
                      <View style={styles.categoryGrid}>
                        {Object.entries(CATEGORY_MAP)
                          .filter(([key]) => key !== 'All') // Exclude 'All'
                          .map(([key, value]) => {
                            const isSelected = editCategory === key;
                            return (
                              <Pressable
                                key={key}
                                onPress={() => setEditCategory(key)}
                                style={[
                                  styles.categoryGridChip,
                                  {
                                    backgroundColor: isSelected ? colors.tint : colors.background,
                                    borderColor: isSelected ? colors.tint : colors.border,
                                  },
                                ]}
                              >
                                <Ionicons name={value.icon as any} size={14} color={isSelected ? '#FFF' : colors.text} />
                                <Text style={[styles.categoryGridChipText, { color: isSelected ? '#FFF' : colors.text }]}>
                                  {value.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                      </View>
                    </View>

                    <View style={styles.formSplitRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>ปริมาณ</Text>
                        <TextInput
                          style={[styles.fieldInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
                          keyboardType="numeric"
                          value={editQty}
                          onChangeText={setEditQty}
                        />
                      </View>
                      <View style={{ flex: 1.2 }}>
                        <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>หน่วยนับ</Text>
                        <TextInput
                          style={[styles.fieldInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
                          value={editUnit}
                          onChangeText={setEditUnit}
                        />
                      </View>
                    </View>

                    <View style={styles.fieldRow}>
                      <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>วันหมดอายุ (ตรวจสอบจากฉลาก)</Text>
                      <TextInput
                        style={[styles.fieldInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
                        placeholder="YYYY-MM-DD"
                        value={editExpiryDate}
                        onChangeText={setEditExpiryDate}
                      />
                      <Text style={{ fontSize: 10, color: colors.textMuted }}>
                        * วันที่เริ่มต้นเป็นค่าประมาณ กรุณาแก้ให้ตรงกับฉลากสินค้า
                      </Text>
                    </View>
                  </View>

                  {errorMsg && (
                    <View style={[styles.alertBanner, { backgroundColor: colors.notification + '15' }]}>
                      <Ionicons name="information-circle-outline" size={16} color={colors.notification} />
                      <Text style={[styles.alertText, { color: colors.notification }]}>{errorMsg}</Text>
                    </View>
                  )}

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
                      disabled={!editName.trim() || !editExpiryDate}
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
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  container: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
  },
  permissionCard: {
    width: '100%',
    maxWidth: 400,
    borderWidth: 1.5,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.05,
    shadowRadius: 15,
    elevation: 3,
  },
  permissionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginVertical: 12,
    textAlign: 'center',
  },
  permissionSubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  permissionFallbackPresets: {
    marginTop: 40,
    width: '100%',
    maxWidth: 400,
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
    paddingHorizontal: 10,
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
    backgroundColor: '#000',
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
    zIndex: 20,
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
    marginBottom: 16,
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
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  categoryGridChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  categoryGridChipText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    marginBottom: 16,
  },
  alertText: {
    fontSize: 11,
    flex: 1,
    lineHeight: 15,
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
  galleryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    width: '100%',
    alignSelf: 'center',
  },
  galleryBtnText: {
    fontSize: 13,
    fontWeight: 'bold',
  },
});
