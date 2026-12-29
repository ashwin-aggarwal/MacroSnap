import type { ComponentProps, ReactNode } from "react";

/** Handwritten, underlined section heading. */
export function Heading({ children, level = 2, className = "" }: { children: ReactNode; level?: 1 | 2 | 3; className?: string }) {
  const Tag = level === 1 ? "h1" : level === 2 ? "h2" : "h3";
  const size = level === 1 ? "text-4xl sm:text-5xl" : level === 2 ? "text-2xl sm:text-3xl" : "text-xl";
  return (
    <Tag className={`font-hand font-semibold leading-tight ${size} ${className}`}>
      <span className="heading-rule">{children}</span>
    </Tag>
  );
}

/** Small handwritten margin note. */
export function Annotation({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`annotation ${className}`}>{children}</p>;
}

/** Uppercase sans label for dense data. */
export function Caps({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`caps ${className}`}>{children}</span>;
}

/** A sheet of paper. */
export function Sheet({ children, className = "", as: Tag = "section", ...rest }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" | "aside" } & Omit<ComponentProps<"div">, "ref">) {
  return (
    <Tag className={`sheet p-4 sm:p-5 ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

export function Button({ variant = "default", size = "md", className = "", ...props }: ComponentProps<"button"> & { variant?: "default" | "primary" | "danger" | "ghost"; size?: "sm" | "md" }) {
  const v = variant === "primary" ? "btn-primary" : variant === "danger" ? "btn-danger" : variant === "ghost" ? "btn-ghost" : "";
  return <button type="button" className={`btn ${v} ${size === "sm" ? "btn-sm" : ""} ${className}`} {...props} />;
}

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input className={`field ${className}`} {...props} />;
}

export function Textarea({ className = "", ...props }: ComponentProps<"textarea">) {
  return <textarea className={`field ${className}`} {...props} />;
}

export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return <select className={`field ${className}`} {...props} />;
}

export function Label({ children, className = "", ...props }: ComponentProps<"label">) {
  return (
    <label className={`block font-sans text-sm font-medium text-ink-2 ${className}`} {...props}>
      {children}
    </label>
  );
}

export function Chip({ active = false, className = "", ...props }: ComponentProps<"button"> & { active?: boolean }) {
  return <button type="button" className={`chip ${active ? "chip-active" : ""} ${className}`} {...props} />;
}

/** Inline status pill with a hand-drawn feel. */
export function Tag({ tone = "neutral", children }: { tone?: "neutral" | "good" | "warn" | "bad" | "info"; children: ReactNode }) {
  const color = tone === "good" ? "text-forest-ink border-forest" : tone === "warn" ? "text-mustard border-mustard" : tone === "bad" ? "text-danger border-danger" : tone === "info" ? "text-olive border-olive" : "text-ink-3 border-line";
  return <span className={`inline-block border px-1.5 py-0.5 font-sans text-[0.7rem] uppercase tracking-wider ${color}`}>{children}</span>;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="sketch-border p-6 text-center">
      <p className="font-hand text-2xl text-ink-2">{title}</p>
      {children && <div className="mt-2 font-sans text-sm text-ink-3">{children}</div>}
    </div>
  );
}

export function Spinner({ label = "Working" }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 font-sans text-sm text-ink-3">
      <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-line border-t-forest" />
      {label}
    </span>
  );
}
