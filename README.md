# EASTERISCO — Archivo Audiovisual (2013 — 2026)

Portfolio editorial de **Héctor Omar Ester (EASTERISCO)** enfocado en montaje, dirección de ritmo y postproducción audiovisual. Reúne **26 obras seleccionadas** (2013–2026) entre ficción/TV, documentales, videoclips, comerciales, motion graphics, VFX y piezas de exhibición.

## Características

- **Galería horizontal continua (Desktop)** con desplazamiento suave por inercia (*lerp*), conversión de rueda vertical a horizontal, arrastre con puntero y navegación por teclado (`←` / `→`).
- **Diseño editorial adaptable (Mobile `< 768px`)** en columna vertical con filtros desplazables.
- **Filtrado por categoría en tiempo real**: Ficción / TV, Documental, Videoclip, Comercial, Exhibición / Arte, Reel, Motion Graphics, VFX / Postproducción y Fashion / Backstage.
- **Vista de detalle expandida**: ficha técnica completa, galería de fotogramas con *filmstrip* interactivo, enlaces a piezas de video y navegación por teclado (`←`, `→`, `Esc`).
- **Sin dependencias ni proceso de compilación**: HTML5, CSS3 y JavaScript vanilla puro con imágenes optimizadas en formato WebP.

## Estructura del proyecto

```text
.
├── index.html          # Estructura principal y vista overlay de detalle
├── styles.css          # Sistema tipográfico editorial, layout y animaciones
├── app.js              # Física del carrusel, filtros, revelados y overlay
├── data/
│   └── obras.json      # Catálogo estructurado de las 26 obras
└── assets/
    └── obras/          # Portadas y fotogramas optimizados en WebP
```

## Cómo ejecutarlo localmente

Como el sitio carga `data/obras.json` mediante `fetch()`, debe abrirse desde un servidor HTTP local (no directamente con `file://`):

**Con Python 3:**
```bash
python -m http.server 8000
```

**Con Node.js:**
```bash
npx serve .
```

Luego abrir `http://localhost:8000` en el navegador.

## Agregar o editar obras

Cada entrada en `data/obras.json` admite la siguiente estructura:

```json
{
  "id": "identificador-unico",
  "titulo": "TÍTULO DE LA OBRA",
  "anio": 2026,
  "categoria": "Ficción / TV",
  "descripcion": "Sinopsis y créditos principales.",
  "ruta_imagen": "assets/obras/obra-cover.webp",
  "ancho": 1920,
  "alto": 1080,
  "crop_focus": "50% 50%",
  "crop_zoom": 1,
  "fit": "contain",
  "bg_color": "#000000",
  "galeria": [
    {
      "ruta_imagen": "assets/obras/obra-01.webp",
      "ancho": 1920,
      "alto": 1080,
      "descripcion": "Pie de foto opcional"
    }
  ],
  "videos": [
    "https://www.youtube.com/embed/..."
  ]
}
```

- `crop_focus` y `crop_zoom` *(opcionales)*: ajustan el encuadre dentro de la tarjeta `3:4` del carrusel.
- `fit: "contain"` y `bg_color` *(opcionales)*: muestran la imagen completa con `object-fit: contain`, margen interno (`14%`) y fondo uniforme sin alterar el tamaño externo de la tarjeta.
- `galeria` y `videos` *(opcionales)*: si `galeria` tiene fotogramas, el primero se usa como imagen destacada del carrusel; si está vacía, se utiliza `ruta_imagen`.

## Publicación en GitHub Pages

Al ser un sitio estático puro, se puede publicar directamente desde **Settings → Pages → Build and deployment**:
- **Source**: `Deploy from a branch`
- **Branch**: `main` / carpeta `/ (root)`
