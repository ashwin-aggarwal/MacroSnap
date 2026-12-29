"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/primitives";
import { isImageFile } from "./images";
import { MAX_PHOTOS, type Mode, type PhotoItem } from "./types";

function Thumb({ photo, index, onRemove }: { photo: PhotoItem; index: number; onRemove: () => void }) {
  const [broken, setBroken] = useState(false);
  return (
    <li className="photo-print relative w-24">
      {broken ? (
        <div className="flex h-24 items-center justify-center overflow-hidden break-all p-1 text-center font-sans text-xs text-ink-3">{photo.file.name} (no preview)</div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- local object URL
        <img src={photo.url} alt={`Selected photo ${index + 1}`} className="h-24 w-full object-cover" onError={() => setBroken(true)} />
      )}
      <Button size="sm" className="mt-1 !min-h-10 w-full" onClick={onRemove} aria-label={`Remove photo ${index + 1}`}>
        Remove
      </Button>
    </li>
  );
}

export function PhotoPicker({ mode, photos, preparing, onAdd, onRemove }: { mode: Mode; photos: PhotoItem[]; preparing: boolean; onAdd: (files: File[]) => void; onRemove: (id: string) => void }) {
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const full = photos.length >= MAX_PHOTOS;

  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const files = Array.from(e.clipboardData?.items ?? [])
        .filter((i) => i.kind === "file" && i.type.startsWith("image/"))
        .map((i) => i.getAsFile())
        .filter((f): f is File => !!f);
      if (!files.length) return;
      e.preventDefault();
      onAdd(files);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [onAdd]);

  function take(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = ""; // allow the same file to be chosen again
    if (files.length) onAdd(files);
  }

  return (
    <div className="space-y-3">
      <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label="Take a photo with the camera" onChange={(e) => take(e.currentTarget)} />
      <input ref={library} type="file" accept="image/*,.heic,.heif" multiple className="sr-only" tabIndex={-1} aria-label="Choose photos" data-testid="log-photo-input" onChange={(e) => take(e.currentTarget)} />

      <div className="space-y-2 sm:hidden">
        <Button variant="primary" className="w-full !py-5 !text-lg" disabled={full} onClick={() => camera.current?.click()}>
          {mode === "label" ? "Photograph the label" : "Take a photo"}
        </Button>
        <Button className="min-h-10 w-full" disabled={full} onClick={() => library.current?.click()}>
          Choose from library
        </Button>
      </div>

      <div
        className={`hidden border border-dashed p-6 text-center sm:block ${dragging ? "border-forest bg-paper-2" : "border-line"}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const files = Array.from(e.dataTransfer.files).filter(isImageFile);
          if (files.length) onAdd(files);
        }}
      >
        <p className="font-hand text-2xl text-ink-2">{mode === "label" ? "Drop a photo of the label here" : "Drop a meal photo here"}</p>
        <p className="mb-3 font-sans text-sm text-ink-3">or paste an image from the clipboard</p>
        <Button variant="primary" disabled={full} onClick={() => library.current?.click()}>
          Browse files
        </Button>
      </div>

      {photos.length > 0 && (
        <ul className="flex flex-wrap gap-3" aria-label="Selected photos">
          {photos.map((p, i) => (
            <Thumb key={p.id} photo={p} index={i} onRemove={() => onRemove(p.id)} />
          ))}
        </ul>
      )}
      <p aria-live="polite" className="annotation">
        {preparing ? "preparing photos…" : full ? `That is the limit of ${MAX_PHOTOS} photos.` : ""}
      </p>
    </div>
  );
}
