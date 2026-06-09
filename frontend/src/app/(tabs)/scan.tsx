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
  ScrollView,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { api } from '@/services/api';
import { fetchProductFromOpenFoodFacts } from '@/services/barcodeService';
import { CATEGORY_MAP } from '@/components/fridge/CategorySelector';

// Scanning presets matching backend mappings for local quick simulation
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

  // Camera permissions
  const [permission, requestPermission] = useCameraPermissions();

  // Scanning states
  const [isScanning, setIsScanning] = useState(true);
  const [scannedResult, setScannedResult] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isManualMode, setIsManualMode] = useState(false);

  // Scanned item editor states
  const [editName, setEditName] = useState('');
  const [editQty, setEditQty] = useState('1');
  const [editUnit, setEditUnit] = useState('ชิ้น');
  const [editExpiryDate, setEditExpiryDate] = useState('');
  const [manualBarcodeInput, setManualBarcodeInput] = useState('');
  const [isBarcodeSearching, setIsBarcodeSearching] = useState(false);
  const [editCategory, setEditCategory] = useState('Pantry');

  // Scanner laser line animation
  const scanLineAnim = useRef(new Animated.Value(0)).current;
  const isAnalyzingRef = useRef(false);

  useEffect(() => {
    if (isScanning && permission?.granted) {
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
  }, [isScanning, scanLineAnim, permission]);

  // Translate laser line value to height interpolation
  const laserTranslateY = scanLineAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 220], // Moves within the scanning frame
  });

  // Main barcode scanning handler
  const handleBarcodeScanned = async ({ type, data }: { type: string; data: string }) => {
    // Avoid double scanning while querying
    if (isAnalyzingRef.current || (!isScanning && type !== 'manual_barcode')) return;
    isAnalyzingRef.current = true;
    setIsLoading(true);
    setErrorMsg(null);
    setIsScanning(false);
    if (type !== 'manual_barcode') {
      setIsManualMode(false);
    }

    console.log(`[Scanner] Scanned barcode: ${data} (${type})`);

    try {
      let productData: any = null;

      // 1. Try local database presets first
      try {
        productData = await qrLookup(data);
        console.log('[Scanner] Local database lookup hit:', productData);
      } catch (localErr) {
        console.log('[Scanner] Local database lookup miss, trying Open Food Facts API...');
      }

      // 2. Try Open Food Facts API if local lookup missed and code is numeric
      if (!productData && /^\d+$/.test(data)) {
        try {
          productData = await fetchProductFromOpenFoodFacts(data);
          console.log('[Scanner] Open Food Facts API lookup hit:', productData);
        } catch (offErr: any) {
          console.warn('[Scanner] Open Food Facts API lookup miss/error:', offErr.message);
        }
      }

      // 3. Try Gemini Barcode Lookup API if both local and OpenFoodFacts missed and code is numeric
      if (!productData && /^\d+$/.test(data)) {
        try {
          productData = await api.lookupBarcodeWithGemini(data);
          console.log('[Scanner] Gemini API barcode lookup hit:', productData);
        } catch (geminiErr: any) {
          console.warn('[Scanner] Gemini API barcode lookup miss/error:', geminiErr.message);
        }
      }

      // 4. Process results
      if (productData) {
        setScannedResult(productData);
        setEditName(productData.name);
        setEditQty(productData.quantity.toString());
        setEditUnit(productData.unit);
        setEditCategory(productData.category);
        setEditExpiryDate(productData.expiryDate);
        setIsManualMode(false);
        setManualBarcodeInput(''); // Clear search input on success
      } else {
        // Fallback to manual entry for unknown barcodes
        setIsManualMode(true);
        setScannedResult({
          name: '',
          category: 'Pantry',
          quantity: 1,
          unit: 'ชิ้น',
          expiryDate: new Date().toISOString().split('T')[0],
          isUnknown: true,
          barcode: data,
        });
        setEditName('');
        setEditQty('1');
        setEditUnit('ชิ้น');
        setEditCategory('Pantry');
        setManualBarcodeInput(data.replace(/\D/g, '')); // Pre-fill search input with scanned barcode (digits only) so user can edit it
        
        // Default expiry date is 7 days from now for unknown manual input
        const defaultExpiry = new Date();
        defaultExpiry.setDate(defaultExpiry.getDate() + 7);
        setEditExpiryDate(defaultExpiry.toISOString().split('T')[0]);

        setErrorMsg(`ไม่พบสินค้า "${data}" ในฐานข้อมูลสากล แต่คุณสามารถป้อนข้อมูลเองเพื่อบันทึกลงตู้เย็นได้`);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'เกิดข้อผิดพลาดในการดึงข้อมูลสินค้า');
      setIsScanning(true);
    } finally {
      setIsLoading(false);
      // Small debounce to reset analyzing state
      setTimeout(() => {
        isAnalyzingRef.current = false;
      }, 1500);
    }
  };

  // Trigger barcode scanning simulation for testing in web/emulator
  const handleSimulateScan = async (code: string) => {
    await handleBarcodeScanned({ type: 'simulated', data: code });
  };

  const handleChooseImage = async () => {
    try {
      // 1. Request/Check media library permission
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        setErrorMsg('กรุณาอนุญาตสิทธิ์เข้าถึงคลังภาพเพื่อเลือกรูปภาพสแกน QR Code');
        setIsScanning(false);
        setIsManualMode(false);
        setScannedResult({
          name: '',
          category: 'Pantry',
          quantity: 1,
          unit: 'ชิ้น',
          expiryDate: new Date().toISOString().split('T')[0],
          isError: true,
        });
        return;
      }

      // 2. Launch image library
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.8,
      });

      if (result.canceled || !result.assets?.[0]?.uri) {
        return;
      }

      const selectedUri = result.assets[0].uri;
      
      // 3. Trigger loader and scan image
      setIsLoading(true);
      setErrorMsg(null);
      setIsScanning(false);
      setIsManualMode(false);

      const decodedCode = await api.scanImageForQR(selectedUri);
      
      // 4. Pass decoded code to normal barcode scan logic
      await handleBarcodeScanned({ type: 'gallery_qr', data: decodedCode });
    } catch (err: any) {
      console.warn('[Gallery Scanner] Error:', err.message);
      // Instead of dead-end error card, route to manual barcode entry
      // EAN-13 numbers are always printed under the bars — user can type them directly
      setIsScanning(false);
      setIsManualMode(true);
      setScannedResult({
        name: '',
        category: 'Pantry',
        quantity: 1,
        unit: 'ชิ้น',
        expiryDate: new Date().toISOString().split('T')[0],
      });
      const defaultExpiry = new Date();
      defaultExpiry.setDate(defaultExpiry.getDate() + 7);
      setEditExpiryDate(defaultExpiry.toISOString().split('T')[0]);
      setEditName('');
      setEditQty('1');
      setEditUnit('ชิ้น');
      setEditCategory('Pantry');
      setErrorMsg('สแกนไม่ติด — ตัวเลขบาร์โค้ดมักพิมพ์อยู่ใต้แถบเสมอ คัดลอกมาพิมพ์ในช่องค้นหาได้เลย หรือเพิ่มสินค้าเองข้างล่าง');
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
      setIsManualMode(false);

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
    setIsManualMode(false);
  };

  // Custom Premium Camera Permission Request Screen
  if (!permission) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.tint} />
        <Text style={[styles.loadingText, { color: colors.textMuted }]}>กำลังเริ่มใช้งานกล้อง...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: colors.background, padding: 24 }]}>
        <View style={[styles.permissionCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
          <View style={[styles.iconCircle, { backgroundColor: colors.tint + '15' }]}>
            <Ionicons name="camera-outline" size={40} color={colors.tint} />
          </View>
          <Text style={[styles.permissionTitle, { color: colors.text }]}>ต้องการสิทธิ์เข้าถึงกล้องถ่ายภาพ</Text>
          <Text style={[styles.permissionSubtitle, { color: colors.textMuted }]}>
            FridgeMate จำเป็นต้องเข้าใช้งานกล้องเพื่อทำการสแกนบาร์โค้ดสากล (EAN/UPC) หรือ QR Code บนบรรจุภัณฑ์สินค้า เพื่อประมวลผลวัตถุดิบและวันหมดอายุได้ทันที
          </Text>
          <Pressable style={[styles.primaryBtn, { backgroundColor: colors.tint, marginTop: 24, flex: 0, alignSelf: 'stretch' }]} onPress={requestPermission}>
            <Text style={[styles.btnText, { color: '#FFF' }]}>อนุญาตการเข้าใช้งานกล้อง</Text>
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
        </View>

        {/* Fallback mockup trigger even without camera permissions (for simulators/web development) */}
        <View style={styles.permissionFallbackPresets}>
          <Text style={[styles.presetHeader, { color: colors.text, textAlign: 'center' }]}>หรือทดสอบด้วยการสแกนจำลอง:</Text>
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
                จัดสินค้าให้อยู่ในกรอบ ระบบจะดึงข้อมูลสินค้าและแนะนำวันหมดอายุโดยอัตโนมัติ
              </Text>

              {/* ViewFinder Camera Overlay */}
              <View style={[styles.viewFinder, { borderColor: colors.text }]}>
                <CameraView
                  style={StyleSheet.absoluteFill}
                  barcodeScannerSettings={{
                    barcodeTypes: ['qr', 'ean13', 'ean8', 'upc_a', 'upc_e', 'code128'],
                  }}
                  onBarcodeScanned={handleBarcodeScanned}
                />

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
                <Text style={[styles.galleryBtnText, { color: colors.tint }]}>เลือกสแกน QR Code จากคลังภาพ</Text>
              </Pressable>

              {/* Preset Triggers for Simulating QR codes */}
              <View style={styles.presetsWrapper}>
                <Text style={[styles.presetHeader, { color: colors.text }]}>เลือกบรรจุภัณฑ์จำลองเพื่อสแกน (สำหรับทดสอบ):</Text>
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
                      <Text style={[styles.fieldLabel, { color: colors.textMuted, marginBottom: 6 }]}>🔢 พิมพ์ตัวเลขบาร์โค้ดใต้แถบ (ฟรี ไม่ใช้ AI)</Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TextInput
                          style={[styles.fieldInput, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.background, letterSpacing: 1.5 }]}
                          value={manualBarcodeInput}
                          onChangeText={(text) => setManualBarcodeInput(text.replace(/\D/g, ''))}
                          placeholder="พิมพ์เลขบาร์โค้ด 8-13 หลัก"
                          keyboardType="numeric"
                          maxLength={16}
                        />
                        <Pressable
                          style={[styles.primaryBtn, { 
                            backgroundColor: manualBarcodeInput.replace(/\s/g, '').length >= 8 ? colors.tint : colors.border,
                            paddingHorizontal: 14,
                            flex: 0,
                          }]}
                          disabled={isBarcodeSearching || manualBarcodeInput.replace(/\s/g, '').length < 8}
                          onPress={async () => {
                            const code = manualBarcodeInput.replace(/\s/g, '');
                            if (code.length < 8) return;
                            setIsBarcodeSearching(true);
                            try {
                              await handleBarcodeScanned({ type: 'manual_barcode', data: code });
                            } catch (e) {
                              // handleBarcodeScanned manages its own error state
                            } finally {
                              setIsBarcodeSearching(false);
                            }
                          }}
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
                      <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>วันหมดอายุ (แนะนำ)</Text>
                      <TextInput
                        style={[styles.fieldInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
                        placeholder="YYYY-MM-DD"
                        value={editExpiryDate}
                        onChangeText={setEditExpiryDate}
                      />
                      <Text style={{ fontSize: 10, color: colors.textMuted }}>
                        * แนะนำวันหมดอายุคำนวณตามหมวดหมู่อาหาร (แก้ไขเพิ่มเติมได้)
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
