# Datos de Prospección

El módulo **Prospección** (`/prospeccion`) muestra estos dos ficheros. Los amplía cada semana la tarea programada de Claude mediante una pull request que hay que aprobar (Merge) en GitHub; tras el despliegue en Vercel aparecen en la app.

Las marcas de «Contactado» y la plantilla de correo no están aquí: se guardan en Supabase (tablas de `scripts/72-prospeccion.sql`), así que actualizar estos ficheros nunca las borra.

## eventos.json

Lista ordenada por `fecha`. Cada elemento:

| campo | contenido |
|---|---|
| `id` | identificador único con año, en minúsculas y con guiones (p. ej. `maraton-madrid-2027`). No cambiarlo nunca: la marca de contactado va ligada a él |
| `evento`, `lugar`, `organizador` | texto |
| `fecha`, `fecha_fin` | `AAAA-MM-DD` (`fecha_fin` vacío si es de un día) |
| `organizadorId` | `id` de organizaciones.json, o vacío |
| `email` | uno o varios separados por `; ` |
| `telefono`, `web` | texto / URL |
| `necesita` | material que alquilaría; si la fecha es aproximada se indica aquí |
| `puntuacion` | 1 a 5 (volumen de material y cercanía a Madrid) |
| `fuente` | URL de donde sale el dato |
| `alta` | `AAAA-MM-DD` en que se añadió |

## organizaciones.json

Lista ordenada por `id`. Campos: `id`, `nombre`, `tipo`, `eventos`, `zona`, `web`, `email`, `telefono`, `persona`, `cargo`, `fuente`, `alta`.

Solo contactos corporativos publicados por la propia organización, con su URL en `fuente`. Sin datos inventados ni correos deducidos.
