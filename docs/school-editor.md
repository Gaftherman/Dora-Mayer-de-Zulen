# Editor de marca por colegio

Permite a **secretaría** editar identidad, textos, colores y contactos, guardar borrador, previsualizar, **publicar versiones** y **revertir**. Las versiones viven en MySQL; el sitio estático (Pages) se reconstruye en CI leyendo el endpoint público.

## Archivos
| Capa | Archivo |
|---|---|
| SQL | `backend/src/main/resources/db/migration/V16__school_editor.sql` (`school_brand_versions`, `school_brand_state`) |
| API | `backend/.../portal/SchoolEditorController.java`, `SchoolBrandStore.java`, `SchoolBrandValidator.java` |
| Pruebas | `backend/src/test/.../portal/SchoolEditorControllerTest.java`, `frontend/scripts/load-brand.test.mjs` |
| CI | `frontend/scripts/load-brand.mjs` |
| UI | `frontend/src/app/editor/school-editor.component.ts` (`SchoolEditorComponent`) |
| Esquema | `frontend/src/app/config/brand.config.json` + `brand.config.ts` (mismo esquema en los tres validadores) |

## Contrato HTTP
Sesión y CSRF son los del portal (cookie `dora_portal_session`, path `/api/portal`). Gate: `portal.private.enabled` (por defecto solo `demo`/`dev` sin `prod`; si está apagado responde 503). Solo rol **SECRETARIA** (TESORERIA/FAMILY → 403, sin sesión → 401). Mutaciones exigen `X-Requested-With: DoraPortal` y `X-Portal-CSRF: <csrf de GET /api/portal/session>`.

| Método y ruta | Auth | Resultado |
|---|---|---|
| `GET /api/portal/staff/school-editor` | SECRETARIA | `EditorView` |
| `PUT /api/portal/staff/school-editor/draft` | SECRETARIA + CSRF | cuerpo = config completa → valida, normaliza y guarda; devuelve `EditorView`. 400 con `detail` si es inválida |
| `POST /api/portal/staff/school-editor/publish` | SECRETARIA + CSRF | cuerpo opcional `{ "note": "..." }` (≤200). Publica **el borrador guardado**; 409 si no hay borrador |
| `GET /api/portal/staff/school-editor/versions/{id}` | SECRETARIA | config de esa versión (404 si no existe) |
| `POST /api/portal/staff/school-editor/versions/{id}/revert` | SECRETARIA + CSRF | crea una **nueva** versión copia de `{id}` (`revertedFrom`) y la publica |
| `GET /api/public/school-brand` | pública | `{ "version": n, "publishedAt": ISO, "config": {...} }`; `404` si nada publicado; `ETag: "brand-v<n>"`, `Cache-Control: public, max-age=60` |

`EditorView = { draft, draftBy, draftUpdatedAt, published: {version, publishedAt, config} | null, versions: [{id, note, createdBy, createdAt, revertedFrom, published}], unpublishedChanges }`.

Notas: las versiones son inmutables; publicar/revertir ocurre en una transacción corta (`SELECT … FOR UPDATE` sobre la fila de estado) y la lectura pública está en Caffeine (TTL 10 min, invalidada al publicar), por lo que el cambio se ve **al instante** en el endpoint público y en la vista previa "Publicada" del editor. Validación estricta: campos desconocidos rechazados, colores `#RRGGBB`, URLs `https`/rutas locales (sin `javascript:`), GA `G-XXXXXXXXXX` o vacío, ≤20 000 caracteres.

## Operación de la versión publicada

1. Flyway crea las tablas de marca con V16. Abre el editor desde secretaría con una sesión del rol SECRETARIA. La ruta /editor carga en el navegador y comprueba la sesión en el servidor.
2. Guarda un borrador y revisa la vista previa. Publicar guarda una nueva versión y la expone en /api/public/school-brand. Revertir publica una copia de la versión elegida.
3. En el entorno de construcción configura SCHOOL_BRAND_URL con la URL HTTPS de ese recurso en el dominio público de Pages. El CI de producción debe usar SCHOOL_BRAND_REQUIRED=true para detectar una configuración inaccesible.
4. Lanza la compilación de Pages después de publicar o revertir. npm run build valida y aplica la marca antes de prerenderizar. Una publicación nueva en la base por sí sola todavía no actualiza el HTML del CDN. GA_MEASUREMENT_ID, si se suministra, tiene precedencia sobre el ID de la marca y solo se usa después del consentimiento.

## Pruebas
```
cd backend  && mvn -q -Dtest=SchoolEditorControllerTest test
cd frontend && node --test scripts/load-brand.test.mjs
```
Los resultados de ejecución están en AUDIT_LOG.md.

## Limitaciones conocidas
- Tres validadores del mismo esquema (Java, TS, MJS): cambiar un campo exige tocar los tres y el JSON.
- Los colores se publican en la config, pero los componentes solo usan `var(--brand-*)` en puntos clave; el resto de utilidades Tailwind con opacidad sigue fija hasta mapear colores en `tailwind.config`.
- La vista previa del editor es una maqueta fiel a header/hero/footer, no el sitio real.
- Un solo borrador compartido (sin bloqueo de edición concurrente; gana el último guardado).
