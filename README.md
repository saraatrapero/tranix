# Tranix

Aplicación de gestión de **Tranix Transportes y Movimientos SL** (Madrid): alquiler de casetas y módulos prefabricados, aseos y WC portátiles, vallas, contenedores y accesorios para obras y eventos.

En producción: https://tranix-rho.vercel.app (Vercel, se publica sola con cada cambio aprobado en `main`).

## Qué hace

| Área | Módulos |
|---|---|
| **Hoy** | Portada con entregas y recogidas, cobros vencidos, presupuestos sin firmar, camiones y eventos |
| **Comercial** | Clientes · Prospección (eventos y organizadores) · Reservas y presupuestos · Seguimiento |
| **Operaciones** | Pedidos · Disponibilidad · Rutas · Flota GPS · Servicios (conductores) · Incidencias y fianzas · Mantenimiento |
| **Finanzas** | Facturación (albaranes, facturas, recurrentes) · Cobros · Contabilidad y Verifactu · Informes |
| **Catálogo** | Artículos y unidades · Proveedores · Ventas/Baja |
| **Administración** | Usuarios, roles y permisos · Seguridad y copias · Configuración |

Firmas: los presupuestos y albaranes se firman desde un enlace o QR, con código de un solo uso por WhatsApp, y generan un informe de evidencias (IP, fecha, dispositivo y cronología encadenada SHA-256).

## Tecnología

- **Next.js 15** (App Router, server actions) + **React 19** + **Tailwind CSS 4** + componentes shadcn/ui.
- **Supabase** (PostgreSQL + Storage). El servidor accede con la clave de servicio; el navegador no lee tablas directamente.
- **Sesión propia** firmada con HMAC (`lib/session.ts`) y permisos por rol y módulo (`lib/auth-helpers.ts`).
- PDF con `pdf-lib`, QR con `qrcode` / `jsqr`, correo con Resend, IA con Gemini.

## Poner en marcha

1. **Base de datos**: en el SQL Editor de Supabase, ejecutar los scripts de `scripts/` **en orden numérico** (empezando por `00-setup-inicial-obligatorio.sql`). Cada funcionalidad nueva trae su script (por ejemplo `72-prospeccion.sql`, `73-codigos-firma.sql`…). Si una pantalla dice «falta crear la tabla», indica qué script ejecutar.
2. **Variables de entorno** (Vercel → Settings → Environment Variables):

   | Variable | Para qué |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Conexión con Supabase |
   | `SESSION_SECRET` | Firma de sesiones, enlaces y códigos de firma (texto largo y aleatorio) |
   | `NEXT_PUBLIC_APP_URL` | Dirección pública de la app (enlaces y QR de firma) |
   | `CRON_SECRET` | Tareas programadas de Vercel Cron (copias, facturas recurrentes, flota) |
   | `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Envío de facturas y albaranes por correo |
   | `GEMINI_API_KEY` (opcional `AI_MODEL`) | Asistente y agentes con IA |
   | `GPS_INGEST_SECRET`, `GPS_ALERT_EMAIL` | Recepción de posiciones GPS y avisos de flota |
   | `GOOGLE_MAPS_API_KEY`, `TRANIX_SEDE_DIRECCION`, `TRANSPORTE_COSTE_KM` | Rutas y costes de transporte |
   | `PEXELS_API_KEY`, `PIXABAY_API_KEY`, `UNSPLASH_ACCESS_KEY` | Búsqueda de fotos de artículos (opcional) |
   | `NEXT_PUBLIC_DEBUG=true` | Solo para depurar: muestra los registros detallados |
3. **Primer administrador**: `scripts/19-sistema-usuarios-permisos.sql` crea el usuario `admin` en `usuarios_sistema`; su contraseña se fija con `scripts/20-fix-admin-password.sql` (genera el hash con `node scripts/generate-admin-hash.mjs` y **cámbiala** después de entrar). El resto de usuarios se dan de alta en **Administración → Gestión de Usuarios**. Los scripts que usan la tabla `profiles` o `auth.users` son del sistema antiguo y ya no sirven.

## Desarrollo

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm test       # pruebas de la lógica crítica (Vitest)
pnpm build      # compilación de producción
```

Cada cambio se propone como *pull request*: GitHub ejecuta pruebas y compilación, y Vercel prepara una vista previa. Al aprobarlo («Merge») se publica.

## Documentación

- `docs/sistemas/`: cómo funcionan los sistemas principales (albaranes y subalbaranes, fotos, reservas y pedidos, stock, extras y facturación recurrente, seguridad y copias, búsqueda de direcciones).
- `docs/historico/`: notas de revisiones y arreglos antiguos, solo como referencia (pueden estar desactualizadas).
- `data/prospeccion/README.md`: formato de los datos del módulo Prospección.
