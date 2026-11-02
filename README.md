# Gallo de Tierra Landscape: site

Static site. No build step. Open with any static server:

    python3 -m http.server 8274   # then http://localhost:8274/

- `index.html`, `css/site.css`, `js/site.js`, `js/i18n.js` (English in the HTML, Spanish + dynamic copy in i18n.js)
- `assets/logo.svg` (+ `logo-mono.svg`, `logo-lime.svg`, `favicon.svg`): truck-wrap lockup rebuilt as vector (`tools/gen_logo.py`, lettering from Oswald, SIL OFL)
- `assets/tex/*.webp`: material textures, all procedurally rendered (`tools/gen_textures.py`), no photos
- `assets/topo-*.svg`, `assets/valley.json`: contour art and Valley map terrain (`tools/gen_topo.py`)
- `assets/truck*.webp|jpg`: web copies of the real truck photo
- `?lang=es` opens the Spanish version directly.
