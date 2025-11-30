import type React from "react"
import type { Metadata } from "next"
import { Suspense } from "react"
import "./globals.css"
// Import package CSS from JS to avoid browser @import limitations during build
// Import explicit CSS file to avoid blob/MIME issues in preview builders
import "tw-animate-css/dist/tw-animate.min.css"
import { ToastProvider } from "@/components/toast-provider"

export const metadata: Metadata = {
  title: "Sistema de Alquiler",
  description: "Aplicación de gestión de alquiler de equipos",
  generator: "v0.app",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="es" className="bg-gray-50">
      <head>
        <link rel="icon" href="/favicon.svg" />
        <link rel="shortcut icon" href="/favicon.ico" />
      </head>
      <body className="font-sans antialiased min-h-screen flex bg-gray-50 text-gray-900">
        <ToastProvider>
          <Suspense fallback={<div className="flex items-center justify-center min-h-screen w-full">Cargando...</div>}>
            <div className="flex w-full min-h-screen">
              {/* Sidebar y contenido principal */}
              {children}
            </div>
          </Suspense>
        </ToastProvider>
      </body>
    </html>
  )
}
