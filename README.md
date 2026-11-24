# learn-thai

Mobilanpassad webbsida för att lära sig grundläggande thailändska inför en resa.
Sidan publiceras med GitHub Pages och kräver ingen build.

## Funktioner

- **Fraser:** drygt 200 fraser i 15 kategorier (bl.a. restaurang, maträtter, hotell,
  taxi, transport, shopping, pengar, massage, tid, hälsa och nödfall). Varje fras har
  thailändsk text, uttal och uppläsning (webbläsarens text-till-tal, `th-TH`).
- **Man/Kvinna:** artighetsord (ครับ/ค่ะ) och "jag" anpassas efter valet.
- **Visa stort:** visa thaitexten i helskärm för personalen. Skärmen hålls tänd där det stöds.
- **Favoriter:** spara fraser och översättningar.
- **Översätt:** skriv eller tala in svenska och få thai, eller spela in thailändskt tal och
  få svenska. Översättning hämtas från MyMemory (`api.mymemory.translated.net`) och tal
  tolkas av webbläsarens taligenkänning, så text och ljud skickas till de tjänsterna.
  Fungerar i webbläsare med taligenkänning (Chrome, Edge, Safari).
- **Öva:** quiz thai → svenska, svenska → thai och lyssning. Fraser man svarar fel på
  kommer tillbaka oftare.
- **Inställningar:** tema (auto/ljust/mörkt), textstorlek, visa/dölj uttal och långsam uppläsning.
- **Offline:** sidan kan installeras på hemskärmen och fungerar utan internet
  (utom översättning och taligenkänning).

## Filer

| Fil | Innehåll |
| --- | --- |
| `index.html` | Sidans struktur och stil |
| `data.js` | Alla fraser |
| `app.js` | Logik |
| `sw.js` | Service worker för offline-läge |
| `manifest.webmanifest`, `icon*` | Installation på hemskärmen |

Fraser läggs till i `data.js` som `[svenska, thai, uttal]`.
