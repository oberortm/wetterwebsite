// Läuft vor dem ersten Zeichnen, damit die Seite nicht kurz in der falschen Farbe aufblitzt.
(function () {
  const dark = matchMedia("(prefers-color-scheme: dark)");
  window.applyTheme = function (theme) {
    let name = theme;
    if (theme === "system") name = dark.matches ? "dark" : "light";
    if (theme === "system-black") name = dark.matches ? "oled" : "light";
    document.documentElement.dataset.theme = name;
  };
  window.savedTheme = function () {
    try {
      return JSON.parse(localStorage.getItem("wetter")).theme || "system";
    } catch {
      return "system";
    }
  };
  applyTheme(savedTheme());
  dark.addEventListener("change", () => applyTheme(savedTheme()));
})();
