import type { JournalSlice } from "./data";
import { subSlice } from "./data";

export * from "./engine";

export function subSliceOf(slice: JournalSlice, r: { start: string; end: string }): JournalSlice {
  return subSlice(slice, r.start, r.end);
}
