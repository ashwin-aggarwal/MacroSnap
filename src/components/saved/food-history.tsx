"use client";
import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Annotation, Spinner, Tag } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";
import { DATA_SOURCE_LABEL } from "@/lib/library/types";
import type { SavedFood, SavedFoodVersion } from "@/lib/saved-foods/service";
import { SourceLink } from "./source-link";
import { mapMacroLine } from "./macros";

/** Where a food's numbers came from, and what they were before each edit. */
export function FoodHistory({ food, showCalories, onClose }: { food: SavedFood; showCalories: boolean; onClose: () => void }) {
  const [data, setData] = useState<{ versions: SavedFoodVersion[]; photoUrl: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api<{ versions: SavedFoodVersion[]; photoUrl: string | null }>(`/api/saved-foods/${food.id}/history`)
      .then((d) => live && setData(d))
      .catch((err: unknown) => live && setError(err instanceof Error ? err.message : "Could not load the history."));
    return () => {
      live = false;
    };
  }, [food.id]);

  return (
    <Dialog open onClose={onClose} title={food.name}>
      <div className="space-y-3 font-sans text-sm">
        <p>
          Numbers from: {DATA_SOURCE_LABEL[food.dataSource]}. {food.verifiedAt ? `Checked by you on ${new Date(food.verifiedAt).toLocaleDateString()}.` : "Not checked yet."} {food.dataSource === "web" && <SourceLink detail={food.sourceDetail} />}
        </p>
        <ol className="space-y-2">
          <li className="border-t border-line-soft pt-2">
            <Tag tone="good">now, version {food.version}</Tag>
            <p className="tabular">{mapMacroLine(food.nutrients, showCalories)} per {food.servingLabel}</p>
          </li>
          {data?.versions.map((v) => (
            <li key={v.version} className="border-t border-line-soft pt-2 text-ink-2">
              <Tag>version {v.version}</Tag> <span className="text-xs text-ink-3">until {new Date(v.replacedAt).toLocaleDateString()}</span>
              <p className="tabular">{mapMacroLine(v.nutrients, showCalories)} per {v.servingLabel}</p>
            </li>
          ))}
        </ol>
        {!data && !error && <Spinner label="Loading history" />}
        {error && <p role="alert" className="text-danger">{error}</p>}
        <Annotation>Each meal keeps the version it was logged with.</Annotation>
        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
        {data?.photoUrl && <img src={data.photoUrl} alt={`Label of ${food.name}`} className="photo-print w-full" />}
      </div>
    </Dialog>
  );
}
