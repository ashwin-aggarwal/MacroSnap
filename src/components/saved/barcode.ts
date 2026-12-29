import { expandUpcE, isValidBarcode } from "@/lib/library/product";

/** Read a product barcode from a photo, on this device. The photo is not uploaded. */
export async function readBarcode(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const { BarcodeFormat, BinaryBitmap, DecodeHintType, HTMLCanvasElementLuminanceSource, HybridBinarizer, MultiFormatReader } = await import("@zxing/library");
    const reader = new MultiFormatReader();
    reader.setHints(new Map<number, unknown>([[DecodeHintType.TRY_HARDER, true], [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.UPC_A, BarcodeFormat.EAN_8, BarcodeFormat.UPC_E]]]) as never);
    // Different sizes and a quarter turn recover most tilted or oversized photos.
    for (const edge of [1200, 700, 2000]) {
      for (const turned of [false, true]) {
        const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
        const w = Math.round(bitmap.width * scale);
        const h = Math.round(bitmap.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = turned ? h : w;
        canvas.height = turned ? w : h;
        const g = canvas.getContext("2d", { willReadFrequently: true });
        if (!g) return null;
        if (turned) {
          g.translate(h, 0);
          g.rotate(Math.PI / 2);
        }
        g.drawImage(bitmap, 0, 0, w, h);
        try {
          const text = reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(new HTMLCanvasElementLuminanceSource(canvas)))).getText();
          const code = isValidBarcode(text) ? text : expandUpcE(text);
          if (code) return code;
        } catch {
          // nothing readable at this size; try the next
        }
      }
    }
    return null;
  } finally {
    bitmap.close();
  }
}
