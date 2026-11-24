/* Sätt tema och textstorlek innan sidan ritas, så att den inte blinkar.
 * Laddas synkront först i <body>; ligger i egen fil så att CSP:n kan
 * förbjuda inline-skript. */
(() => {
  try {
    const d = document.documentElement;
    const t = localStorage.getItem("thai-theme");
    if (t === "light" || t === "dark") d.setAttribute("data-theme", t);
    const s = localStorage.getItem("thai-size");
    if (s === "l" || s === "xl") d.setAttribute("data-size", s);
    if (localStorage.getItem("thai-rom") === "0") d.classList.add("no-rom");
  } catch {
    /* lagring saknas: använd standard */
  }
})();
