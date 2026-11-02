import {
  BarcodeFormat, BinaryBitmap, DecodeHintType, GlobalHistogramBinarizer,
  HybridBinarizer, MultiFormatReader, RGBLuminanceSource,
} from '@zxing/library';

interface BarcodeImage {
  bitmap: { width: number; height: number; data: Uint8Array };
}

export function decodeBarcodeZXing(image: BarcodeImage): string | null {
  const { width, height, data } = image.bitmap;
  const luminances = new Uint8ClampedArray(width * height);
  for (let i = 0; i < luminances.length; i++) {
    luminances[i] = 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2];
  }
  const source = new RGBLuminanceSource(luminances, width, height);
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E, BarcodeFormat.CODE_39, BarcodeFormat.CODE_128,
  ]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  const reader = new MultiFormatReader();
  for (const binarizer of [new HybridBinarizer(source), new GlobalHistogramBinarizer(source)]) {
    try {
      // decode() without hints resets the reader's configuration.
      return reader.decode(new BinaryBitmap(binarizer), hints).getText();
    } catch { /* Try the other thresholding method before reporting a miss. */ }
  }
  return null;
}
