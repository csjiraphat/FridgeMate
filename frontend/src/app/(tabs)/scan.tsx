import { Colors, type ColorTheme } from '@/constants/Colors';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from 'expo-router/react-navigation';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useIngredientScanner } from '@/hooks/useIngredientScanner';
import { QR_PRESETS, SCAN_FORMATS, SCAN_LOGIN_NOTICE } from '@/constants/Scanner';
import { useFridge } from '@/store/FridgeStore';
import { LoginRequiredNotice } from '@/components/common/LoginRequiredNotice';
import { CATEGORY_MAP } from '@/components/fridge/CategorySelector';
import { ScanExpiryField } from '@/components/fridge/ScanExpiryField';

const loadingMessages = {
  image: 'กำลังอ่านรหัสจากรูปภาพ',
  lookup: 'อ่านรหัสแล้ว กำลังค้นหาสินค้า',
  save: 'กำลังบันทึกเข้าตู้เย็น',
};

const feedbackMessages = {
  missing: { title: 'ไม่พบข้อมูลสินค้า', detail: 'คุณสามารถกรอกข้อมูลเองโดยใช้ข้อมูลบนฉลากได้' },
  unavailable: { title: 'ค้นหาสินค้าไม่ได้ในตอนนี้', detail: 'ตรวจสอบการเชื่อมต่อแล้วลองใหม่ หรือกรอกข้อมูลเองได้เลย' },
  unreadable: { title: 'อ่านรหัสไม่สำเร็จ', detail: 'ลองเลือกรูปที่เห็นรหัสชัดเจน หรือพิมพ์เลขบาร์โค้ด' },
  'camera-error': { title: 'เปิดกล้องไม่ได้', detail: 'เลือกภาพที่เห็นรหัสชัดเจน หรือพิมพ์เลขบาร์โค้ดแทน' },
};

interface ScanButtonProps {
  colors: ColorTheme;
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}

function ScanButton({ colors, label, onPress, primary, disabled, icon }: ScanButtonProps) {
  const foreground = primary && !disabled ? colors.onTint : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, {
        backgroundColor: disabled ? colors.border : primary ? colors.tint : colors.cardBackground,
        borderColor: primary && !disabled ? colors.tint : colors.border,
        opacity: pressed ? 0.75 : 1,
      }]}
    >
      {icon && <Ionicons name={icon} size={19} color={foreground} />}
      <Text style={[styles.buttonLabel, { color: foreground }]}>{label}</Text>
    </Pressable>
  );
}

export default function ScanScreen() {
  const { user } = useFridge();
  const router = useRouter();
  const colors = Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
  if (!user) {
    return <LoginRequiredNotice {...SCAN_LOGIN_NOTICE} colors={colors} onLogin={() => router.push('/auth/login')} />;
  }
  return <MemberScanScreen key={user.id} colors={colors} />;
}

function MemberScanScreen({ colors }: { colors: ColorTheme }) {
  const [permission, requestPermission] = useCameraPermissions();
  const isFocused = useIsFocused();
  const [showCategories, setShowCategories] = useState(false);
  const scanner = useIngredientScanner();
  const { screen, pending, feedback, decodedCode } = scanner;
  const inputStyle = [styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }];
  const cardStyle = [styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }];
  const headingStyle = [styles.heading, { color: colors.text }];
  const textStyle = [styles.description, { color: colors.textMuted }];
  const labelStyle = [styles.label, { color: colors.text }];
  const barcodeReady = /^\d{8,14}$/.test(scanner.manualBarcodeInput);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        <View style={styles.content}>
          {pending ? (
            <View style={[cardStyle, styles.centered]} accessibilityLiveRegion="polite" aria-live="polite">
              <ActivityIndicator size="large" color={colors.textMuted} />
              <Text style={[headingStyle, styles.centeredText]}>{loadingMessages[pending]}</Text>
            </View>
          ) : screen === 'camera' ? (
            <View style={styles.cameraPanel}>
              <Text accessibilityRole="header" style={[headingStyle, styles.centeredText]}>สแกนบาร์โค้ดหรือ QR Code</Text>
              {permission?.granted ? (
                <>
                  <Text style={[textStyle, styles.centeredText]}>จัดรหัสให้อยู่ในกรอบ แล้วตรวจข้อมูลสินค้าก่อนบันทึก</Text>
                  <View style={[styles.viewfinder, { borderColor: colors.border }]}>
                    {isFocused && (
                      <CameraView style={StyleSheet.absoluteFill} barcodeScannerSettings={{ barcodeTypes: SCAN_FORMATS }}
                        onBarcodeScanned={scanner.handleBarcodeScanned} facing="back" onMountError={scanner.handleCameraError} />
                    )}
                    <View pointerEvents="none" style={[styles.guide, { borderColor: colors.tint }]} />
                  </View>
                </>
              ) : (
                <>
                  <Text style={[textStyle, styles.centeredText]}>
                    {!permission ? 'กำลังตรวจสิทธิ์กล้อง' : !permission.canAskAgain && Platform.OS === 'web'
                      ? 'เปิดสิทธิ์กล้องในการตั้งค่าของเว็บไซต์ หรือเลือกวิธีด้านล่าง'
                      : 'อนุญาตให้ FridgeMate ใช้กล้องเพื่ออ่านรหัสบนบรรจุภัณฑ์'}
                  </Text>
                  {permission && (permission.canAskAgain || Platform.OS !== 'web') && (
                    <ScanButton colors={colors} primary icon="camera-outline"
                      label={permission.canAskAgain ? 'อนุญาตให้ใช้กล้อง' : 'เปิดการตั้งค่าสิทธิ์กล้อง'}
                      onPress={() => {
                        if (permission.canAskAgain) void requestPermission().catch(scanner.handleCameraError);
                        else void Linking.openSettings().catch(scanner.handleCameraError);
                      }} />
                  )}
                </>
              )}
              <ScanButton colors={colors} label="สแกนจากรูปภาพ" icon="images-outline" onPress={scanner.handleChooseImage} />
              <ScanButton colors={colors} label="พิมพ์เลขบาร์โค้ด" icon="keypad-outline" onPress={scanner.openBarcodeEntry} />
              <ScanButton colors={colors} label="กรอกข้อมูลสินค้าเอง" icon="create-outline" onPress={scanner.openManualForm} />
              {__DEV__ && (
                <View style={styles.presets}>
                  <Text style={labelStyle}>ทดสอบด้วยรหัสจำลอง</Text>
                  {QR_PRESETS.map((preset) => (
                    <ScanButton key={preset.code} colors={colors} label={preset.label + ' · ' + preset.brand}
                      onPress={() => scanner.handleBarcodeScanned({ data: preset.code })} />
                  ))}
                </View>
              )}
            </View>
          ) : screen === 'barcode' ? (
            <View style={cardStyle}>
              <Text accessibilityRole="header" style={headingStyle}>พิมพ์เลขบาร์โค้ด</Text>
              <Text style={textStyle}>ใช้ตัวเลข 8–14 หลักที่พิมพ์ใต้บาร์โค้ด</Text>
              <TextInput
                accessibilityLabel="เลขบาร์โค้ด"
                autoFocus
                keyboardType="number-pad"
                maxLength={14}
                value={scanner.manualBarcodeInput}
                onChangeText={(value) => scanner.setManualBarcodeInput(value.replace(/\D/g, ''))}
                onSubmitEditing={() => { if (barcodeReady) void scanner.lookupCode(scanner.manualBarcodeInput); }}
                style={inputStyle}
              />
              <ScanButton colors={colors} label="ค้นหาสินค้า" primary disabled={!barcodeReady}
                onPress={() => void scanner.lookupCode(scanner.manualBarcodeInput)} />
              <ScanButton colors={colors} label="กรอกข้อมูลสินค้าเอง" onPress={scanner.openManualForm} />
              <ScanButton colors={colors} label="กลับไปหน้าสแกน" onPress={scanner.handleCancelScan} />
            </View>
          ) : screen === 'feedback' && feedback ? (
            <View style={cardStyle}>
              <Text accessibilityRole="alert" style={headingStyle}>{feedbackMessages[feedback].title}</Text>
              {!!decodedCode && <Text selectable style={labelStyle}>รหัสที่อ่านได้ {decodedCode}</Text>}
              <Text style={textStyle}>{feedbackMessages[feedback].detail}</Text>
              <ScanButton colors={colors} primary label="กรอกข้อมูลสินค้าเอง" onPress={scanner.openManualForm} />
              {feedback === 'unavailable' && !!decodedCode && (
                <ScanButton colors={colors} label="ลองค้นหาอีกครั้ง" onPress={() => void scanner.lookupCode(decodedCode)} />
              )}
              {(feedback === 'unreadable' || feedback === 'camera-error') && (
                <ScanButton colors={colors} label="เลือกรูปภาพ" onPress={scanner.handleChooseImage} />
              )}
              <ScanButton colors={colors} label="พิมพ์เลขบาร์โค้ด" onPress={scanner.openBarcodeEntry} />
              <ScanButton colors={colors} label="กลับไปหน้าสแกน" onPress={scanner.handleCancelScan} />
            </View>
          ) : (
            <View style={cardStyle}>
              <Text accessibilityRole="header" style={headingStyle}>
                {scanner.isProductFound ? 'พบข้อมูลสินค้า' : 'กรอกข้อมูลสินค้าเอง'}
              </Text>
              {!!decodedCode && <Text selectable style={textStyle}>รหัสที่อ่านได้ {decodedCode}</Text>}
              {scanner.errorMsg && <Text accessibilityRole="alert" style={{ color: colors.notificationText }}>{scanner.errorMsg}</Text>}
              <View style={styles.field}>
                <Text style={labelStyle}>ชื่อวัตถุดิบ</Text>
                <TextInput accessibilityLabel="ชื่อวัตถุดิบ" autoFocus={!scanner.isProductFound && !scanner.errorMsg}
                  value={scanner.editName} onChangeText={scanner.setEditName} style={inputStyle} />
              </View>
              <View style={styles.split}>
                <View style={styles.splitField}>
                  <Text style={labelStyle}>ปริมาณ</Text>
                  <TextInput accessibilityLabel="ปริมาณ" keyboardType="decimal-pad"
                    value={scanner.editQty} onChangeText={scanner.setEditQty} style={inputStyle} />
                </View>
                <View style={styles.splitField}>
                  <Text style={labelStyle}>หน่วย</Text>
                  <TextInput accessibilityLabel="หน่วย" value={scanner.editUnit} onChangeText={scanner.setEditUnit} style={inputStyle} />
                </View>
              </View>
              <View style={styles.field}>
                <Text style={labelStyle}>หมวดหมู่อาหาร</Text>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: showCategories }}
                  style={[styles.button, { borderColor: colors.border }]} onPress={() => setShowCategories(!showCategories)}>
                  <Text style={labelStyle}>{CATEGORY_MAP[scanner.editCategory]?.label ?? scanner.editCategory}</Text>
                  <Ionicons name={showCategories ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
                </Pressable>
                {showCategories && (
                  <View style={styles.field}>
                    {Object.entries(CATEGORY_MAP).filter(([key]) => key !== 'All').map(([key, { label }]) => (
                      <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: key === scanner.editCategory }}
                        style={[styles.button, { borderColor: colors.border }]} onPress={() => {
                          scanner.setEditCategory(key);
                          setShowCategories(false);
                        }}>
                        <Text style={labelStyle}>{label}</Text>
                        {key === scanner.editCategory && <Ionicons name="checkmark" color={colors.text} size={18} />}
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
              <ScanExpiryField colors={colors} estimate={scanner.estimatedExpiry}
                confirmed={scanner.confirmedExpiry} onConfirm={scanner.setConfirmedExpiry} />
              <ScanButton colors={colors} label="บันทึกเข้าตู้เย็น" icon="basket-outline" primary
                disabled={!scanner.editName.trim() || !scanner.confirmedExpiry} onPress={() => {
                  setShowCategories(false);
                  void scanner.handleSaveScannedItem();
                }} />
              <ScanButton colors={colors} label="กลับไปหน้าสแกน" onPress={() => {
                setShowCategories(false);
                scanner.handleCancelScan();
              }} />
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, padding: 20 },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12 },
  centered: { alignItems: 'center', paddingVertical: 24 },
  centeredText: { textAlign: 'center' },
  heading: { fontSize: 21, fontWeight: '700' },
  description: { fontSize: 14, lineHeight: 21 },
  cameraPanel: { gap: 12 },
  viewfinder: { width: '100%', maxWidth: 320, aspectRatio: 1, alignSelf: 'center', borderRadius: 16, borderWidth: 1,
    overflow: 'hidden', backgroundColor: '#171B1D', alignItems: 'center', justifyContent: 'center' },
  guide: { width: '82%', height: '44%', borderWidth: 2, borderRadius: 12 },
  presets: { gap: 8, marginTop: 12 },
  button: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderRadius: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonLabel: { fontSize: 14, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  label: { fontSize: 14, fontWeight: '700' },
  field: { gap: 6 },
  split: { flexDirection: 'row', gap: 12 },
  splitField: { flex: 1, minWidth: 0, gap: 6 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15 },
});