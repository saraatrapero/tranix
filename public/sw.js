/* Tranix: service worker sencillo para usar la app instalada y sin cobertura.
 * - Recursos estáticos (/_next/static, iconos): primero la caché.
 * - Páginas: primero la red; sin conexión, la última copia guardada (o un aviso).
 * - Nunca guarda llamadas a la API ni acciones del servidor (POST), ni páginas públicas de firma.
 */
const VERSION = "tranix-v1"
const ESTATICOS = `${VERSION}-estaticos`
const PAGINAS = `${VERSION}-paginas`

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(PAGINAS).then((c) => c.addAll(["/offline.html"])).then(() => self.skipWaiting()))
})

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})

self.addEventListener("fetch", (e) => {
  const req = e.request
  if (req.method !== "GET") return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith("/api/") || url.pathname.includes("/firmar/") || url.pathname.startsWith("/login")) return

  if (url.pathname.startsWith("/_next/static/") || /\.(png|svg|ico|woff2?)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then(
        (r) =>
          r ||
          fetch(req).then((res) => {
            if (res.ok) caches.open(ESTATICOS).then((c) => c.put(req, res.clone()))
            return res
          }),
      ),
    )
    return
  }

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !res.redirected) caches.open(PAGINAS).then((c) => c.put(req, res.clone()))
          return res
        })
        .catch(() => caches.match(req).then((r) => r || caches.match("/offline.html"))),
    )
  }
})
