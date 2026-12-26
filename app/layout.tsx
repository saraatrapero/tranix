import type { Metadata } from "next"
import { Inter } from "next/font/google"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/sonner"
import { Confirmador } from "@/components/confirmador"
import { AsistenteAyuda } from "@/components/asistente-ayuda"

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" })

export const metadata: Metadata = {
  title: "Tranix - Sistema de Gestión de Alquileres",
  description: "Sistema de gestión de alquileres de artículos para eventos",
    generator: 'v0.app'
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
        </ThemeProvider>
      </body>
    </html>
  )
}
