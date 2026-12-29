"use client";

import dynamic from "next/dynamic";
import { Spinner } from "@/components/ui/primitives";
import type { LogFlowProps } from "./types";

// The form reads browser-only state (saved draft, clock, speech support) on first render.
const LogFlow = dynamic(() => import("./log-flow").then((m) => m.LogFlow), {
  ssr: false,
  loading: () => <Spinner label="Opening the journal…" />,
});

export function LogFlowLoader(props: LogFlowProps) {
  return <LogFlow {...props} />;
}
