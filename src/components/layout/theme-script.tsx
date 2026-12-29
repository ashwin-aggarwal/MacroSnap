import { headers } from "next/headers";

/** Applies the saved theme before paint to avoid a flash. Preference is mirrored in localStorage by the settings page. */
export async function ThemeScript() {
  const code = `(function(){try{var t=localStorage.getItem('macrosnap-theme')||'system';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;
  const nonce = (await headers()).get("content-security-policy")?.match(/'nonce-([^']+)'/)?.[1];
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: code }} />;
}
