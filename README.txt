BLADE CLASH: NEXUS — PWA
========================

CO JE V BALÍČKU
index.html – poslední Visual UI Fixed verze hry, doplněná o registraci SW a manifest.
sw.js – verzovaná cache, offline režim a řízené aktualizace.
manifest.json – identita aplikace, instalace, barvy, režim landscape.
icons/ – instalační ikony včetně maskable verze.

SPUŠTĚNÍ
1. V aktuální hře otevři Settings > Save & backup > Export Save.
2. Rozbal ZIP do jedné složky. Strukturu souborů neměň.
3. Nahraj soubory do stejného adresáře na HTTPS hostingu (např. GitHub Pages).
   Pro lokální test otevři terminál v této složce a spusť:
   python -m http.server 8000
   Potom v Chrome/Edge otevři http://localhost:8000/
4. Nech online načíst hru a v Settings > Offline & updates ověř stav
   „Offline ready — core game cached“.
5. V prohlížeči zvol instalaci aplikace (pokud ji nabízí).
6. Importuj svůj dřívější JSON save, pokud se původní postup nenačetl.

DŮLEŽITÉ
Service worker nefunguje při otevření index.html přes file:// (dvojklik).
HTTPS nebo localhost jsou nutné. První příprava offline cache vyžaduje internet.
Three.js 0.160.1 se stáhne z jsDelivr nebo záložního unpkg. Standardní hra
má po dokončení cache fungovat offline; volitelné Bloom moduly se ukládají
při prvním online použití. Pokud byly všechny potřebné moduly úspěšně načteny,
může Bloom fungovat offline také. Prohlížeč může cache za určitých okolností vymazat.

PROGRES
Service worker nečte ani nemaže localStorage nebo IndexedDB. Stávající ukládání
je zachováno. Při přechodu z file:// na HTTPS/localhost se mění úložiště prohlížeče;
starý save se automaticky nepřenese. Použij Export Save a Import Save.

AKTUALIZACE
Při změně index.html, manifestu, ikon či SW zvyš VERSION v sw.js. Nahraj všechny
soubory společně. Nová cache se vytvoří, než nový SW převezme kontrolu.
Starý SW zůstane aktivní, dokud nezavřeš všechny jeho karty, nebo v nastavení
nepotvrdíš APPLY UPDATE. Potom použij RELOAD GAME. Aktualizaci dělej v lobby.
Cache se čistí jen v rámci této aplikace a jejího konkrétního umístění.

Pokud přidáš další vlastní assety, přidej je do seznamu SHELL ve sw.js.
Cache je určena výhradně pro tento balíček a připnutou verzi Three.js.
