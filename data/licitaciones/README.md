# Datos de Licitaciones

El módulo **Licitaciones** (`/licitaciones`) muestra `licitaciones.json`, que amplía el «Agente de licitaciones» mediante una pull request que hay que aprobar. También muestra las que se añaden en la app leyendo un pliego en PDF y las que entran solas cada día (ver abajo).

El estado, las notas, los pliegos leídos en la app y los datos de la empresa se guardan en Supabase (`scripts/77-licitaciones.sql`): actualizar este fichero no los borra. Si una licitación está en los dos sitios con el mismo `id`, manda lo guardado en la app.

Cada elemento (el formato exacto está en `lib/licitaciones.ts`):

| campo | contenido |
|---|---|
| `id` | organismo y expediente en minúsculas y con guiones. No cambiarlo nunca |
| `objeto`, `organismo`, `provincia`, `expediente`, `duracion` | texto; vacío si no consta |
| `importe` | número, presupuesto base sin IVA, o `null` |
| `fin_plazo`, `hora_fin` | `AAAA-MM-DD` y `HH:MM`; vacío si no consta; si no es de fuente oficial, con `sin_confirmar` |
| `fuente` | URL `https://`, oficial siempre que se pueda |
| `modalidad` | `alquiler`, `servicio` o `compra`; no ponerlo si no se sabe |
| `epigrafes` | lista con uno o varios de `EPIGRAFES` (`lib/licitaciones.ts`), escritos igual |
| `sin_confirmar` | `true` si los datos vienen de una web que no es la oficial; si no, no ponerlo |
| `alta` | `AAAA-MM-DD` en que se añadió |
| `resumen` | listas de frases: `necesidades`, `mejoras`, `penalizaciones`, `criterios`, `solvencia`, `garantias`, `documentacion` |

`provincia` admite varias separadas por comas. Lo marcado `sin_confirmar` se oculta solo cuando llega el mismo anuncio por la búsqueda automática, salvo que ya tenga estado o notas.

Un apartado vacío significa «no consta o no se ha leído el pliego», nunca «no hay». Sin datos inventados.

## Búsqueda automática

`/api/cron/licitaciones` lee a diario los dos ficheros de datos abiertos del Ministerio de Hacienda: licitaciones de la Plataforma de Contratación y las que le envían las plataformas autonómicas. No incluyen contratos menores. El filtro (palabras en castellano, catalán, gallego y euskera, y códigos CPV) está en `lib/licitaciones-oficiales.ts`; si falta o sobra algo, se cambia ahí y se añade el caso a `tests/licitaciones-oficiales.test.ts`.

Necesita `scripts/79-licitaciones-automaticas.sql` y la variable `CRON_SECRET` en Vercel. Los cambios de plazo, importe y anulaciones se actualizan solos sin tocar el estado, las notas ni lo leído de los pliegos.
