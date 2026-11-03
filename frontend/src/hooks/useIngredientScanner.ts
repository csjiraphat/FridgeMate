import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { api } from '@/services/api';
import { SCAN_LOGIN_NOTICE } from '@/constants/Scanner';
import { lookupLocalBarcodeProduct } from '@/services/localBarcodeCatalog';
import { fetchProductFromOpenFoodFacts, type OFFProductResult } from '@/services/barcodeService';
import { useFridge } from '@/store/FridgeStore';
import { defaultScanExpiry, validateScanForm } from '@/utils/scannerForm';

type ScanResult = OFFProductResult & { barcode?: string; isUnknown?: boolean; isError?: boolean };

export function useIngredientScanner() {
  const { user, qrLookup, addIngredient } = useFridge();
  const router = useRouter();
  const busy = useRef(false);
  const mounted = useRef(true);
  const currentUserId = useRef(user?.id ?? null);
  currentUserId.current = user?.id ?? null;
  const [isScanning, setIsScanning] = useState(true);
  const [scannedResult, setScannedResult] = useState<ScanResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isManualMode, setIsManualMode] = useState(false);
  const [editName, setEditName] = useState('');
  const [editQty, setEditQty] = useState('1');
  const [editUnit, setEditUnit] = useState('ชิ้น');
  const [editExpiryDate, setEditExpiryDate] = useState('');
  const [editCategory, setEditCategory] = useState('Pantry');
  const [manualBarcodeInput, setManualBarcodeInput] = useState('');
  const [isBarcodeSearching, setIsBarcodeSearching] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function isActiveMember(userId = currentUserId.current) {
    return mounted.current && userId !== null && currentUserId.current === userId;
  }

  function requireMember() {
    if (isActiveMember()) return true;
    if (mounted.current) setErrorMsg(SCAN_LOGIN_NOTICE.message);
    return false;
  }

  function showProduct(product: ScanResult, manual = false) {
    if (!isActiveMember()) return;
    setScannedResult(product);
    setEditName(product.name);
    setEditQty(String(product.quantity));
    setEditUnit(product.unit);
    setEditCategory(product.category);
    setEditExpiryDate(product.expiryDate);
    setIsManualMode(manual);
    setIsScanning(false);
    setManualBarcodeInput(manual ? product.barcode?.replace(/\D/g, '') || '' : '');
  }

  function handleManualEntry(message?: unknown) {
    if (!requireMember()) return;
    showProduct({ name: '', category: 'Pantry', quantity: 1, unit: 'ชิ้น', expiryDate: defaultScanExpiry(), isUnknown: true }, true);
    setErrorMsg(typeof message === 'string' ? message : null);
  }

  async function resolveProduct(rawCode: string) {
    const owner = currentUserId.current;
    if (!isActiveMember(owner)) return;
    const code = rawCode.trim();
    if (!code) throw new Error('ไม่พบข้อมูลในรหัส กรุณาสแกนใหม่');
    let product: OFFProductResult | null = lookupLocalBarcodeProduct(code);
    if (!product) {
      try { product = await qrLookup(code); } catch { /* Unknown package: try product databases. */ }
    }
    if (!isActiveMember(owner)) return;
    if (!product && /^\d{8,14}$/.test(code)) {
      try { product = await fetchProductFromOpenFoodFacts(code); } catch { /* Try the existing lookup fallback. */ }
      if (!isActiveMember(owner)) return;
      if (!product) {
        try { product = await api.lookupBarcodeWithGemini(code); } catch { /* Allow manual entry for an unknown product. */ }
      }
    }
    if (!isActiveMember(owner)) return;
    if (product) {
      showProduct(product);
    } else {
      showProduct({ name: '', category: 'Pantry', quantity: 1, unit: 'ชิ้น', expiryDate: defaultScanExpiry(), barcode: code, isUnknown: true }, true);
      setErrorMsg(`อ่านรหัสได้แล้ว แต่ไม่พบข้อมูลสินค้า กรุณากรอกข้อมูลเอง (รหัส: ${code})`);
    }
  }

  async function runScan(task: () => Promise<string>, manual = false) {
    if (!requireMember() || busy.current) return;
    const owner = currentUserId.current;
    busy.current = true;
    setIsLoading(true);
    setIsBarcodeSearching(manual);
    setErrorMsg(null);
    setIsScanning(false);
    try {
      const code = await task();
      if (isActiveMember(owner)) await resolveProduct(code);
    } catch (error) {
      if (isActiveMember(owner)) handleManualEntry(error instanceof Error ? error.message : 'สแกนไม่สำเร็จ กรุณาพิมพ์บาร์โค้ดหรือกรอกข้อมูลเอง');
    } finally {
      busy.current = false;
      if (mounted.current) {
        setIsLoading(false);
        setIsBarcodeSearching(false);
      }
    }
  }

  async function handleBarcodeScanned({ type, data }: { type: string; data: string }) {
    if (!isScanning && type !== 'manual_barcode') return;
    await runScan(async () => data, type === 'manual_barcode');
  }

  async function handleChooseImage() {
    if (!requireMember() || busy.current) return;
    const owner = currentUserId.current;
    busy.current = true;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 1 });
      if (result.canceled || !result.assets?.[0] || !isActiveMember(owner)) return;
      const asset = result.assets[0];
      // The gallery already owns the lock. Decode and resolve within the same operation.
      setIsLoading(true);
      setErrorMsg(null);
      setIsScanning(false);
      const code = await api.scanImageForQR(asset.uri, asset.file);
      if (isActiveMember(owner)) await resolveProduct(code);
    } catch (error) {
      if (isActiveMember(owner)) handleManualEntry(error instanceof Error ? error.message : 'อ่านรหัสจากภาพไม่สำเร็จ กรุณาลองภาพใหม่หรือพิมพ์บาร์โค้ด');
    } finally {
      busy.current = false;
      if (mounted.current) setIsLoading(false);
    }
  }

  async function handleSaveScannedItem() {
    if (!requireMember() || busy.current) return;
    const error = validateScanForm(editName, editQty, editUnit, editExpiryDate);
    setErrorMsg(error);
    if (error) return;
    const owner = currentUserId.current;
    busy.current = true;
    setIsLoading(true);
    try {
      await addIngredient({ name: editName.trim(), category: editCategory, quantity: Number(editQty), unit: editUnit.trim(), expiryDate: editExpiryDate });
      if (isActiveMember(owner)) {
        handleCancelScan();
        router.push('/(tabs)');
      }
    } catch {
      if (isActiveMember(owner)) setErrorMsg('ไม่สามารถบันทึกวัตถุดิบลงตู้เย็นได้ กรุณาลองอีกครั้ง');
    } finally {
      busy.current = false;
      if (mounted.current) setIsLoading(false);
    }
  }

  function handleCancelScan() {
    setScannedResult(null);
    setErrorMsg(null);
    setManualBarcodeInput('');
    setIsManualMode(false);
    setIsScanning(true);
  }

  return {
    isScanning, scannedResult, isLoading, errorMsg, isManualMode,
    editName, setEditName, editQty, setEditQty, editUnit, setEditUnit,
    editExpiryDate, setEditExpiryDate, editCategory, setEditCategory,
    manualBarcodeInput, setManualBarcodeInput, isBarcodeSearching,
    handleBarcodeScanned, handleChooseImage, handleSaveScannedItem,
    handleCancelScan, handleManualEntry,
  };
}
