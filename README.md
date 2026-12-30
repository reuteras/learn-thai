# learn-thai

<img src="assets/logo.png" alt="learn-thai icon" width="96">

Mobilanpassad webbapp för att lära sig grundläggande thailändska inför en resa:
fraser med uttal och uppläsning, översättning och övningar. Fungerar offline.

## Använd

Öppna <https://reuteras.github.io/learn-thai/> i mobilen. Välj "Lägg till på
hemskärmen" (Safari: dela-menyn, Chrome: menyn) så fungerar sidan som en app,
även utan internet.

## Funktioner

- **Fraser:** drygt 200 fraser i 15 kategorier (bl.a. restaurang, maträtter,
  hotell, taxi, transport, shopping, pengar, massage, tid, hälsa och nödfall).
  Varje fras har thailändsk text, uttal och uppläsning (webbläsarens
  text-till-tal, `th-TH`).
- **Man/Kvinna:** artighetsord (ครับ/ค่ะ) och "jag" (ผม/ฉัน) anpassas efter valet.
- **Visa stort:** thaitexten i helskärm att visa för personalen. Skärmen hålls
  tänd där det stöds.
- **Favoriter:** spara fraser och egna översättningar.
- **Översätt:** skriv eller tala in svenska och få thai, eller spela in
  thailändskt tal och få svenska.
- **Öva:** quiz thai → svenska, svenska → thai och lyssning. Fraser man svarar
  fel på kommer tillbaka oftare.
- **Inställningar:** tema (auto/ljust/mörkt), textstorlek, visa/dölj uttal och
  långsam uppläsning.

Uppläsning kräver en thailändsk röst i enheten. Saknas den: iOS
Inställningar → Hjälpmedel → Uppläst innehåll → Röster → Thai; Android
Inställningar → Text-till-tal.

## Integritet

- Inställningar, favoriter och översättningshistorik sparas bara i
  webbläsaren (`localStorage`, nycklar `thai-*`).
- **Översätt** skickar texten till MyMemory (`api.mymemory.translated.net`).
  Gratistjänsten har en daglig gräns.
- Taligenkänning sköts av webbläsaren, som kan skicka ljudet till sin
  leverantör (Google i Chrome, Apple i Safari). Fungerar i Chrome, Edge och
  Safari.
- Allt annat (fraser, uppläsning, quiz) körs lokalt och fungerar offline.

## Utveckling

Ingen build, inga beroenden: ren HTML, CSS och JavaScript.

| Fil | Innehåll |
| --- | --- |
| `index.html` | Struktur och stil |
| `data.js` | Alla fraser och kategorier |
| `app.js` | Logik |
| `theme-init.js` | Sätter tema och textstorlek innan sidan ritas |
| `sw.js` | Service worker för offline-läge |
| `manifest.webmanifest`, `icon*`, `apple-touch-icon.png` | Installation på hemskärmen |
| `tests/` | Tester, körs med Node.js utan npm-paket |

Kör lokalt (service worker och taligenkänning kräver `localhost` eller HTTPS):

```sh
python3 -m http.server 8000
```

och öppna <http://localhost:8000/>.

### Lägga till fraser

Fraser ligger i `data.js` som `[svenska, thai, uttal]` under respektive
kategori. Platshållare som ersätts efter Man/Kvinna-valet:

| Platshållare | Man | Kvinna |
| --- | --- | --- |
| `{k}` artighetsord i påstående | ครับ | ค่ะ |
| `{q}` artighetsord i fråga | ครับ | คะ |
| `{me}` jag | ผม | ฉัน |

### Offline-cache

`sw.js` visar den sparade versionen direkt och hämtar en ny i bakgrunden, så
ändringar syns från andra gången sidan öppnas. Lägger du till en ny fil som
ska fungera offline, lägg den i `ASSETS` och höj `CACHE` (t.ex. `thai-v2` →
`thai-v3`).

### Kontroller och publicering

- Lokalt: `pre-commit install` en gång, sedan körs kontrollerna vid varje
  commit (eller `pre-commit run --all-files`).
- CI kör super-linter och testerna på push och pull requests
  (`.github/workflows/linter.yml`). Prettier är avstängt.
- Testerna kan köras lokalt med `node --test tests/*.test.js`. De kontrollerar
  fraserna i `data.js`, offline-läget och logiken i `app.js` mot en enkel
  låtsaswebbläsare (`tests/dom.js`), utan nätverk.
- Dependabot håller actions och pre-commit-hooks uppdaterade, med en veckas
  väntetid.
- Sidan har en Content-Security-Policy i `index.html`: inga inline-skript,
  och nätverksanrop bara till den egna domänen och MyMemory.
- Sidan publiceras med GitHub Pages från `main` när en PR slås ihop.
  Ändringar till `main` går via pull request.

Instruktioner för kodagenter finns i [AGENTS.md](AGENTS.md).

## Fel och förslag

- Fel, felaktiga översättningar eller uttal: öppna ett
  [issue](https://github.com/reuteras/learn-thai/issues).
- Säkerhetsproblem: rapportera privat enligt [SECURITY.md](SECURITY.md),
  inte som issue.
- Pull requests med nya eller rättade fraser tas gärna emot. Håll dig till
  formatet i `data.js`, och se till att CI (super-linter) är grön.

## Licens

[MIT](LICENSE)
