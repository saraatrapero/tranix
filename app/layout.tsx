import type { Metadata, Viewport } from "next"
import { Inter } from "next/font/google"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/sonner"
import { Confirmador } from "@/components/confirmador"
import { AsistenteAyuda } from "@/components/asistente-ayuda"
import { RegistrarSW } from "@/components/registrar-sw"

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" })

export const metadata: Metadata = {
  title: "Tranix - Sistema de Gestión de Alquileres",
  description: "Sistema de gestión de alquileres de artículos para eventos",
  applicationName: "Tranix",
  // App instalable en iPad/iPhone («Añadir a pantalla de inicio»)
  appleWebApp: { capable: true, title: "Tranix", statusBarStyle: "black-translucent" },
  icons: { icon: "/icono-192.png", apple: "/icono-apple-180.png" },
}

export const viewport: Viewport = {
  themeColor: "#111111",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          {children}
          <Toaster />
          <Confirmador />
          <AsistenteAyuda />
          <RegistrarSW />
        </ThemeProvider>
      </body>
    </html>
  )
}
