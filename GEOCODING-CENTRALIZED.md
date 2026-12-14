# Búsqueda de Direcciones - Configuración Centralizada

## Cómo funciona (actualizado)

Todas las búsquedas pasan por el **servidor**. El navegador solo llama a `/api/geocode` (mismo origen):
la CSP de la app (`connect-src`) bloquea cualquier llamada directa a servicios externos, y Nominatim exige
un `User-Agent` propio que el navegador no permite fijar.

Cadena de servicios (todos gratuitos, sin clave), en `lib/geocoding-server.ts`:

1. **CartoCiudad (IGN)** – callejero oficial de España. Autocompletar con `/candidates`; coordenadas con `/find`.
2. **Photon (komoot / OpenStreetMap)** – respaldo pensado para "buscar mientras escribes". Uso razonable (hay límite no publicado).
3. **Nominatim (OSM)** – último recurso solo para coordenadas, 1 petición/segundo, con caché.

Caché en memoria (búsquedas 1 h, coordenadas 7 días). Si el tráfico crece, se puede autoalojar Photon.

- `GET /api/geocode?q=...` → sugerencias · `?id=&type=` → detalle de un candidato · `?cp=28942` → municipio y provincia
- Cliente: `lib/geocoding-client.ts`
- Rutas, distancia de entrega y servicios usan `geocodificar()` del mismo módulo.

