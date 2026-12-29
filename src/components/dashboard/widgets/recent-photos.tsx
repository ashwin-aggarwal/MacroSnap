import Link from "next/link";
import type { DataFor } from "../widget-data";
import { Empty } from "./shell";

export function RecentPhotos({ data }: { data: DataFor<"recent_photos"> }) {
  if (data.photos.length === 0) return <Empty>No food photos in your recent meals.</Empty>;
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2">
      {data.photos.map((p) => (
        <li key={p.mealId}>
          <Link href={`/meals/${p.mealId}`} className="photo-print relative block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.url} alt={p.title} className="aspect-square w-full object-cover" loading="lazy" />
            {p.isDemo && <span className="tape absolute left-1 top-1 font-sans text-[0.65rem]">demo</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
