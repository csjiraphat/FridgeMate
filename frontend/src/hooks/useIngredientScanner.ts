import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { api } from '@/services/api';
import { lookupLocalBarcodeProduct } from '@/services/localBarcodeCatalog';
import { fetchProductFromOpenFoodFacts, type OFFProductResult } from '@/services/barcodeService';
import { useFridge } from '@/store/FridgeStore';
import { defaultScanExpiry, validateScanForm } from '@/utils/scannerForm';

type ScanResult = OFFProductResult & { barcode?: string; isUnknown?: boolean; isError?: boolean };

export function useIngredientScanner() {
  const { qrLookup, addIngredient } = useFridge();
  const router = useRouter();
  const busy = useRef(false);
  const mounted = useRef(true);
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

  function showProduct(product: ScanResult, manual = false) {
    if (!mounted.current) return;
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
    showProduct({ name: '', category: 'Pantry', quantity: 1, unit: 'ชิ้น', expiryDate: defaultScanExpiry(), isUnknown: true }, true);
    setErrorMsg(typeof message === 'string' ? message : null);
  }

  async function resolveProduct(rawCode: string) {
    const code = rawCode.trim();
    if (!code) throw new Error('ไม่พบข้อมูลในรหัส กรุณาสแกนใหม่');
    let product: OFFProductResult | null = lookupLocalBarcodeProduct(code);
    if (!product) {
      try { product = await qrLookup(code); } catch { /* Unknown package: try product databases. */ }
    }
    if (!product && /^\d{8,14}$/.test(code)) {
      try { product = await fetchProductFromOpenFoodFacts(code); } catch { /* Try the existing lookup fallback. */ }
      if (!product) {
        try { product = await api.lookupBarcodeWithGemini(code); } catch { /* Allow manual entry for an unknown product. */ }
      }
    }
    if (!mounted.current) return;
    if (product) {
      showProduct(product);
    } else {
      showProduct({ name: '', category: 'Pantry', quantity: 1, unit: 'ชิ้น', expiryDate: defaultScanExpiry(), barcode: code, isUnknown: true }, true);
      setErrorMsg(`อ่านรหัสได้แล้ว แต่ไม่พบข้อมูลสินค้า กรุณากรอกข้อมูลเอง (รหัส: ${code})`);
    }
  }

  async function runScan(task: () => Promise<string>, manual = false) {
    if (busy.current) return;
    busy.current = true;
    setIsLoading(true);
    setIsBarcodeSearching(manual);
    setErrorMsg(null);
    setIsScanning(false);
    try {
      await resolveProduct(await task());
    } catch (error) {
      if (mounted.current) handleManualEntry(error instanceof Error ? error.message : 'สแกนไม่สำเร็จ กรุณาพิมพ์บาร์โค้ดหรือกรอกข้อมูลเอง');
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
    if (busy.current) return;
    busy.current = true;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 1 });
      if (result.canceled || !result.assets?.[0] || !mounted.current) return;
      const asset = result.assets[0];
      // The gallery already owns the lock. Decode and resolve within the same operation.
      setIsLoading(true);
      setErrorMsg(null);
      setIsScanning(false);
      await resolveProduct(await api.scanImageForQR(asset.uri, asset.file));
    } catch (error) {
      if (mounted.current) handleManualEntry(error instanceof Error ? error.message : 'อ่านรหัสจากภาพไม่สำเร็จ กรุณาลองภาพใหม่หรือพิมพ์บาร์โค้ด');
    } finally {
      busy.current = false;
      if (mounted.current) setIsLoading(false);
    }
  }

  async function handleSaveScannedItem() {
    if (busy.current) return;
    const error = validateScanForm(editName, editQty, editUnit, editExpiryDate);
    setErrorMsg(error);
    if (error) return;
    busy.current = true;
    setIsLoading(true);
    try {
      await addIngredient({ name: editName.trim(), category: editCategory, quantity: Number(editQty), unit: editUnit.trim(), expiryDate: editExpiryDate });
      if (mounted.current) {
        handleCancelScan();
        router.push('/(tabs)');
      }
    } catch {
      if (mounted.current) setErrorMsg('ไม่สามารถบันทึกวัตถุดิบลงตู้เย็นได้ กรุณาลองอีกครั้ง');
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
