import { useEffect, useState } from "react";
export function ThemePicker() {
  const [theme, setTheme] = useState(
    localStorage.getItem("pp-theme") || "dark",
  );
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: light)");
    const apply = () => {
      document.documentElement.dataset.theme =
        theme === "system" ? (media.matches ? "light" : "dark") : theme;
    };
    apply();
    localStorage.setItem("pp-theme", theme);
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
  return (
    <select
      aria-label="Appearance"
      value={theme}
      onChange={(e) => setTheme(e.target.value)}
    >
      <option value="dark">Dark</option>
      <option value="light">Light</option>
      <option value="system">System</option>
    </select>
  );
}
