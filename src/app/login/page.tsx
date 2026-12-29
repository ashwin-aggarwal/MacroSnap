import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-6 py-10">
      <p className="font-hand text-5xl font-bold">MacroSnap</p>
      <p className="mt-1 font-hand text-xl text-ink-3">a personal food notebook</p>
      <div className="sheet mt-8 p-5">
        <LoginForm next={next ?? "/"} initialError={error ?? null} />
      </div>
      <p className="mt-6 font-sans text-xs text-ink-3">Private by design: only accounts created by the owner can sign in. Photos and notes stay in your own Supabase project.</p>
    </main>
  );
}
