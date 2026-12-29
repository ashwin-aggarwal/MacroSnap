"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/primitives";

interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Dictation button. Renders nothing when the browser has no speech recognition. */
export function MicButton({ onText }: { onText: (text: string) => void }) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ref = useRef<Recognition | null>(null);
  const Ctor = recognitionCtor();

  useEffect(() => () => ref.current?.abort(), []);

  if (!Ctor) return null;

  function toggle() {
    if (listening) {
      ref.current?.stop();
      return;
    }
    const r = new Ctor!();
    r.lang = navigator.language || "en-US";
    r.interimResults = false;
    r.continuous = true;
    r.onresult = (e) => {
      let said = "";
      for (let i = e.resultIndex; i < e.results.length; i++) said += e.results[i][0]?.transcript ?? "";
      if (said.trim()) onText(said.trim());
    };
    r.onerror = (e) => setProblem(e.error === "not-allowed" ? "Microphone access was not allowed." : "Dictation stopped. You can type instead.");
    r.onend = () => setListening(false);
    ref.current = r;
    setProblem(null);
    try {
      r.start();
      setListening(true);
    } catch {
      setProblem("Dictation could not start.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button onClick={toggle} aria-pressed={listening} className="min-h-10">
        <span aria-hidden="true">{listening ? "■" : "●"}</span>
        {listening ? "Stop dictating" : "Dictate"}
      </Button>
      <span aria-live="polite" className="annotation">
        {problem ?? (listening ? "listening…" : "")}
      </span>
    </div>
  );
}
