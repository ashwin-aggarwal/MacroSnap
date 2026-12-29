export type Theme = "light" | "dark" | "system";

/** Mirror the theme in localStorage (read by ThemeScript) and apply it now. */
export function applyTheme(theme: Theme) {
  try {
    localStorage.setItem("macrosnap-theme", theme);
  } catch {
    // Storage can be blocked; the class below still applies for this visit.
  }
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}
