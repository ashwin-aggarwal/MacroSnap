import { inflateSync } from "node:zlib";

export const MAX_PDF_PAGES = 8;
/** Hosted requests are cut off at 4.5 MB. */
export const MAX_PDF_BYTES = 4 * 1024 * 1024;
const MAX_INFLATED = 8 * 1024 * 1024;

const pagesIn = (text: string) => text.match(/\/Type\s*\/Page(?![A-Za-z])/g)?.length ?? 0;

/** How many pages a PDF has, or null when that cannot be told (damaged or locked). Pages may sit inside compressed object streams. */
export function countPdfPages(file: Buffer): number | null {
  if (!file.subarray(0, 1024).includes("%PDF-")) return null;
  const text = file.toString("latin1");
  if (/\/Encrypt\s+\d+\s+\d+\s+R/.test(text)) return null;
  let pages = pagesIn(text);
  let budget = MAX_INFLATED;
  for (const m of text.matchAll(/\/Type\s*\/ObjStm/g)) {
    const from = text.indexOf("stream", m.index);
    const to = text.indexOf("endstream", from);
    if (from < 0 || to < 0) return null;
    const start = from + 6 + (text.startsWith("\r\n", from + 6) ? 2 : 1);
    try {
      const out = inflateSync(file.subarray(start, to), { maxOutputLength: budget, finishFlush: 2 });
      budget -= out.length;
      pages += pagesIn(out.toString("latin1"));
    } catch {
      return null;
    }
    if (budget <= 0) return null;
  }
  return pages || null;
}
