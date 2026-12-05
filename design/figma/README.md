# Plugin local de Figma · Dora Mayer

Crea 9 frames nativos y editables (auto-layout, texto y formas): **Portada**, **Familia** y **Secretaría** a **360 / 768 / 1280 px**. Datos ficticios; sin red ni publicación.

## Importar
1. Figma de escritorio → menú **Plugins → Development → Import plugin from manifest…**
2. Elegir `design/figma/manifest.json`.
3. Abrir un archivo de diseño y ejecutar **Plugins → Development → Dora Mayer · Frames demo**.
4. (Opcional) cargar el escudo, por ejemplo `frontend/public/images/insignia.png`; si no, se dibuja un círculo dorado editable.
5. **Crear frames**.

## Notas
- Paleta y textos están al inicio de `code.js` (`P`, `BRAND`); mantenerlos alineados con `frontend/src/app/config/brand.config.json`.
- Usa la fuente Inter (siempre disponible). Para Merriweather / Plus Jakarta Sans, cámbiala en los estilos de texto dentro de Figma.
- Cada ejecución crea frames nuevos; borre los anteriores si repite.
- `networkAccess: none`: el plugin no hace ninguna petición.
