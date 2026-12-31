import type { FoodDraftData } from "@/lib/library/product";

export const MAX_TEXT = 20_000;
export const MAX_DOCUMENTS = 100;

/** A menu, chart or PDF, with the foods read from it. */
export interface NutritionDocument {
  id: string;
  title: string;
  kind: "pdf" | "photos" | "text";
  notes: string | null;
  body: string | null;
  fileCount: number;
  foods: DocumentFood[];
  /** It listed more foods than were read. */
  hasMore: boolean;
  createdAt: string;
}

export type DocumentFood = Pick<FoodDraftData, "name" | "brand" | "servingLabel" | "servingAmount" | "servingUnit" | "servingGrams" | "servingMl" | "nutrients" | "warnings">;

/** Ties a saved food to its line in the document. */
export const documentSource = (doc: Pick<NutritionDocument, "id" | "title">, row: number) => ({ documentId: doc.id, document: doc.title, row });
