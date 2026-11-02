import products from '../data/barcodeProducts.json';
import type { OFFProductResult } from './barcodeService';

interface CatalogEntry {
  name: string;
  category: string;
  quantity: number;
  unit: string;
  sources: string[];
  verifiedAt: string;
}

const catalog: Record<string, CatalogEntry> = products;

export function lookupLocalBarcodeProduct(code: string): OFFProductResult | null {
  const barcode = code.trim();
  if (!Object.prototype.hasOwnProperty.call(catalog, barcode)) return null;
  const { name, category, quantity, unit } = catalog[barcode];
  // A product code does not identify the expiry date of an individual package.
  return { name, category, quantity, unit, expiryDate: '' };
}
