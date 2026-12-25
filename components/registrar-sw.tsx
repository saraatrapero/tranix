"use client"

import { useEffect } from "react"

/** Registra el service worker (app instalable y uso sin cobertura). Solo en producción. */
export function RegistrarSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return
    navigator.serviceWorker.register("/sw.js").catch(() => {})
  }, [])
  return null
}
