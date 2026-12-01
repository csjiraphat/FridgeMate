import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { api } from '@/services/api';
import { lookupLocalBarcodeProduct } from '@/services/localBarcodeCatalog';
import { fetchProductFromOpenFoodFacts, type OFFProductResult } from '@/services/barcodeService';
import { useFridge } from '@/store/FridgeStore';
import { defaultScanExpiry, validateScanForm } from '@/utils/scannerForm';
import { formatThaiDateOnly } from '@/utils/localDate';

type ScanScreen = 'camera' | 'barcode' | 'feedback' | 'form';
type ScanFeedback = 'missing' | 'unavailable' | 'unreadable' | 'camera-error';
type PendingAction = 'image' | 'lookup' | 'save';
export type ConfirmedExpiry = { date: string; source: 'label' | 'estimate' };

export function useIngredientScanner() {
  const { user, qrLookup, addIngredient } = useFridge();
  const router = useRouter();
  const busy = useRef(false);
  const mounted = useRef(true);
  const currentUserId = useRef(user?.id ?? null);
  currentUserId.current = user?.id ?? null;

  const [screen, setScreen] = useState<ScanScreen>('camera');
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const [decodedCode, setDecodedCode] = useState('');
  const [isProductFound, setIsProductFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editQty, setEditQty] = useState('1');
  const [editUnit, setEditUnit] = useState('ชิ้น');
  const [editCategory, setEditCategory] = useState('Pantry');
  const [estimatedExpiry, setEstimatedExpiry] = useState('');
  const [confirmedExpiry, setConfirmedExpiry] = useState<ConfirmedExpiry | null>(null);
  const [manualBarcodeInput, setManualBarcodeInput] = useState('');

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function isActiveMember(owner = currentUserId.current) {
    return mounted.current && owner !== null && currentUserId.current === owner;
  }

  function showForm(product: OFFProductResult | null) {
    setIsProductFound(product !== null);
    setEditName(product?.name ?? '');
    setEditQty(String(product?.quantity ?? 1));
    setEditUnit(product?.unit ?? 'ชิ้น');
    setEditCategory(product?.category ?? 'Pantry');
    const suggestion = product ? product.expiryDate : defaultScanExpiry();
    setEstimatedExpiry(formatThaiDateOnly(suggestion) ? suggestion : '');
    setConfirmedExpiry(null);
    setErrorMsg(null);
    setScreen('form');
  }

  function showFeedback(result: ScanFeedback) {
    setFeedback(result);
    setScreen('feedback');
  }

  async function resolveProduct(rawCode: string, owner: string | null) {
    const code = rawCode.trim();
    setDecodedCode(code);
    if (!code) {
      showFeedback('unreadable');
      return;
    }

    setPending('lookup');
    let lookupFailed = false;
    async function tryLookup(lookup: () => Promise<OFFProductResult | null>) {
      try {
        return await lookup();
      } catch {
        lookupFailed = true;
        return null;
      }
    }

    let product = lookupLocalBarcodeProduct(code);
    if (!product) product = await tryLookup(() => qrLookup(code));
    if (!isActiveMember(owner)) return;
    if (!product && /^\d{8,14}$/.test(code)) {
      product = await tryLookup(() => fetchProductFromOpenFoodFacts(code));
      if (!isActiveMember(owner)) return;
      if (!product) product = await tryLookup(() => api.lookupBarcodeWithGemini(code));
    }
    if (!isActiveMember(owner)) return;

    if (product) showForm(product);
    else showFeedback(lookupFailed ? 'unavailable' : 'missing');
  }

  function finishOperation() {
    busy.current = false;
    if (mounted.current) setPending(null);
  }

  async function lookupCode(code: string) {
    if (!isActiveMember() || busy.current) return;
    const owner = currentUserId.current;
    busy.current = true;
    try {
      await resolveProduct(code, owner);
    } finally {
      finishOperation();
    }
  }

  function handleBarcodeScanned({ data }: { data: string }) {
    if (screen === 'camera') void lookupCode(data);
  }

  async function handleChooseImage() {
    if (!isActiveMember() || busy.current) return;
    const owner = currentUserId.current;
    busy.current = true;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 1 });
      const asset = result.assets?.[0];
      if (result.canceled || !asset || !isActiveMember(owner)) return;
      setDecodedCode('');
      setPending('image');
      const code = await api.scanImageForQR(asset.uri, asset.file);
      if (isActiveMember(owner)) await resolveProduct(code, owner);
    } catch {
      if (isActiveMember(owner)) showFeedback('unreadable');
    } finally {
      finishOperation();
    }
  }

  async function handleSaveScannedItem() {
    if (!isActiveMember() || busy.current) return;
    const error = confirmedExpiry
      ? validateScanForm(editName, editQty, editUnit, confirmedExpiry.date)
      : 'เลือกวันที่จากฉลากหรือยืนยันวันที่ประมาณก่อนบันทึก';
    setErrorMsg(error);
    if (error || !confirmedExpiry) return;

    const owner = currentUserId.current;
    const name = editName.trim();
    busy.current = true;
    setPending('save');
    try {
      await addIngredient({ name, category: editCategory, quantity: Number(editQty), unit: editUnit.trim(), expiryDate: confirmedExpiry.date });
      if (isActiveMember(owner)) {
        handleCancelScan();
        router.navigate({ pathname: '/(tabs)', params: { added: name } });
      }
    } catch {
      if (isActiveMember(owner)) setErrorMsg('บันทึกไม่สำเร็จ ข้อมูลที่กรอกยังอยู่ กดลองบันทึกอีกครั้งได้');
    } finally {
      finishOperation();
    }
  }

  function openBarcodeEntry() {
    setManualBarcodeInput(/^\d{8,14}$/.test(decodedCode) ? decodedCode : '');
    setScreen('barcode');
  }

  function handleCancelScan() {
    setFeedback(null);
    setDecodedCode('');
    setManualBarcodeInput('');
    setErrorMsg(null);
    setScreen('camera');
  }

  return {
    screen, pending, feedback, decodedCode, isProductFound, errorMsg,
    editName, setEditName, editQty, setEditQty, editUnit, setEditUnit,
    editCategory, setEditCategory, estimatedExpiry, confirmedExpiry, setConfirmedExpiry,
    manualBarcodeInput, setManualBarcodeInput, lookupCode,
    handleBarcodeScanned, handleChooseImage, handleSaveScannedItem, handleCancelScan,
    openBarcodeEntry,
    openManualForm: () => showForm(null),
    handleCameraError: () => showFeedback('camera-error'),
  };
}
