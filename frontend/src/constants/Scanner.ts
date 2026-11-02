import type { BarcodeType } from 'expo-camera';

export const SCAN_FORMATS: BarcodeType[] = [
  'qr', 'ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39',
];

export const QR_PRESETS = [
  { code: 'qr-milk-123', label: '🥛 นมสดพาสเจอร์ไรส์', brand: 'เมจิ' },
  { code: 'qr-salmon-456', label: '🐟 แซลมอนนอร์เวย์', brand: 'ตราซีเฟรช' },
  { code: 'qr-cheese-789', label: '🧀 เชดดาร์ชีสแผ่น', brand: 'Allowrie' },
  { code: 'qr-chicken-012', label: '🍗 อกไก่สดอนามัย', brand: 'S-Pure' },
  { code: 'qr-broccoli-345', label: '🥦 บล็อคโคลี่ออร์แกนิก', brand: 'ดอยคำ' },
];
