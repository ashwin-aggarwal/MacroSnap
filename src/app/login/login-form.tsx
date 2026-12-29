"use client";
import { useState, type FormEvent } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { safePath } from "@/lib/http/safe-path";
import { Button, Input, Label } from "@/components/ui/primitives";

export function LoginForm({ next, initialError }: { next: string; initialError: string | null }) {
  const [mode, setMode] = useState<"password" | "magic">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(initialError);
  const [tone, setTone] = useState<"error" | "info">("error");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const supabase = createSupabaseBrowserClient();
    try {
      if (mode === "password") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        window.location.href = safePath(next);
      } else {
        const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`, shouldCreateUser: false } });
        if (error) throw error;
        setTone("info");
        setMessage("Check your email for a sign-in link. (Supabase's built-in mailer allows a few emails per hour.)");
      }
    } catch (err) {
      setTone("error");
      setMessage(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" aria-label="Sign in">
      <div>
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" />
      </div>
      {mode === "password" && (
        <div>
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1" />
        </div>
      )}
      {message && (
        <p role="alert" className={`font-sans text-sm ${tone === "error" ? "text-danger" : "text-forest-ink"}`}>
          {message}
        </p>
      )}
      <Button type="submit" variant="primary" className="w-full" disabled={busy}>
        {busy ? "Signing in…" : mode === "password" ? "Sign in" : "Email me a link"}
      </Button>
      <button type="button" className="w-full font-sans text-sm text-ink-3 underline" onClick={() => setMode(mode === "password" ? "magic" : "password")}>
        {mode === "password" ? "Use an email link instead" : "Use a password instead"}
      </button>
    </form>
  );
}
