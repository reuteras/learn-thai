# AGENTS.md

Static web app (Swedish UI) for learning basic Thai, published with GitHub
Pages from `main`. Follows `dev-docs` (`docs/web.md`, `docs/github.md`).

## Shape

- No build, no npm, no dependencies. Plain HTML, CSS and JavaScript; keep
  it that way. Don't add a framework, bundler or CDN script.
- `index.html`: markup and all CSS. `app.js`: logic. `data.js`: phrases as
  `[svenska, thai, uttal]` with `{k}`, `{q}`, `{me}` placeholders.
  `theme-init.js`: runs before first paint. `sw.js`: offline cache.
- `tests/`: run with Node's built-in test runner. `tests/dom.js` is a small
  DOM with only what `app.js` uses; extend it instead of adding jsdom.
- UI text, comments and README are in Swedish.

## Rules

- Everything put into `innerHTML` goes through `esc()`, including text from
  the translation API and `localStorage`.
- The Content-Security-Policy `<meta>` in `index.html` allows no inline
  scripts and no event handler attributes. New scripts go in their own file.
  A new external service needs a `connect-src` entry and a line in the
  README's "Integritet" section.
- A new file that has to work offline goes into `ASSETS` in `sw.js`, and
  `CACHE` is bumped (`thai-vN`).

## Checks

- Local: `pre-commit run --all-files` (hygiene hooks, betterleaks,
  markdownlint).
- CI only, never locally: super-linter (Biome lint, ESLint, htmlhint and
  more) and the tests (`node --test tests/*.test.js`) in
  `.github/workflows/linter.yml`. Prettier and codespell are off
  on purpose. Biome rules to follow are listed in `dev-docs` `docs/web.md`.
- Manual: `python3 -m http.server 8000`, open <http://localhost:8000/>, check
  the browser console for CSP errors.
