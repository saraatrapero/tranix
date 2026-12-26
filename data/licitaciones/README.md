# Datos de Licitaciones

El módulo **Licitaciones** (`/licitaciones`) muestra `licitaciones.json`, que amplía el «Agente de licitaciones» mediante una pull request que hay que aprobar. También muestra las que se añaden en la app leyendo un pliego en PDF.

El estado, las notas, los pliegos leídos en la app y los datos de la empresa se guardan en Supabase (`scripts/77-licitaciones.sql`): actualizar este fichero no los borra. Si una licitación está en los dos sitios con el mismo `id`, manda lo guardado en la app.

Cada elemento (el formato exacto está en `lib/licitaciones.ts`):

| campo | contenido |
|---|---|
| `id` | organismo y expediente en minúsculas y con guiones. No cambiarlo nunca |
| `objeto`, `organismo`, `provincia`, `expediente`, `duracion` | texto; vacío si no consta |
| `importe` | número, presupuesto base sin IVA, o `null` |
| `fin_plazo`, `hora_fin` | `AAAA-MM-DD` y `HH:MM`; vacío si no está confirmado |
| `fuente` | URL oficial `https://` |
| `alta` | `AAAA-MM-DD` en que se añadió |
| `resumen` | listas de frases: `necesidades`, `mejoras`, `penalizaciones`, `criterios`, `solvencia`, `garantias`, `documentacion` |

Un apartado vacío significa «no consta o no se ha leído el pliego», nunca «no hay». Sin datos inventados.
