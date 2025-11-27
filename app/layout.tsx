import type React from "react"
import type { Metadata } from "next"
import { Suspense } from "react"
import "./globals.css"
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
      <body className="font-sans antialiased min-h-screen flex flex-col items-center justify-center bg-gray-50 text-gray-900">
        <div className="w-full max-w-4xl mx-auto px-4 py-8">
          <ToastProvider>
            <Suspense fallback={<div className="flex items-center justify-center min-h-screen">Cargando...</div>}>
              {children}
            </Suspense>
          </ToastProvider>
        </div>
      </body>
    </html>
  )
}
