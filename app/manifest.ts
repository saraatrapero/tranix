import type { MetadataRoute } from "next"

/** Para instalar Tranix en la pantalla de inicio del iPad o el móvil como una app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tranix · Gestión de alquileres",
    short_name: "Tranix",
    description: "Reservas, pedidos, servicios, facturación y flota de Tranix",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#111111",
    theme_color: "#111111",
    lang: "es",
    icons: [
      { src: "/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icono-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Mis servicios", url: "/servicios", icons: [{ src: "/icono-192.png", sizes: "192x192" }] },
      { name: "Hoy", url: "/", icons: [{ src: "/icono-192.png", sizes: "192x192" }] },
    ],
  }
}
