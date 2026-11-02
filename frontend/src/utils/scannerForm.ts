export function defaultScanExpiry(): string {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function validateScanForm(name: string, quantity: string, unit: string, expiry: string): string | null {
  if (!name.trim()) return 'กรุณากรอกชื่อสินค้า';
  const amount = Number(quantity);
  if (!Number.isFinite(amount) || amount <= 0) return 'กรุณากรอกปริมาณเป็นตัวเลขที่มากกว่า 0';
  if (!unit.trim()) return 'กรุณากรอกหน่วยนับ';
  const date = new Date(`${expiry}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== expiry) {
    return 'กรุณากรอกวันหมดอายุที่ถูกต้องในรูปแบบ YYYY-MM-DD';
  }
  return null;
}
