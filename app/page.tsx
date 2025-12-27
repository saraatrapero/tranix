'use client'

import { useState, useRef, useEffect } from 'react'
import QRCodeStyling from 'qr-code-styling'

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center">
      <div className="container flex flex-col items-center justify-center gap-12 px-4 py-16">
        <h1 className="text-5xl font-bold tracking-tight sm:text-7xl">
          Bienvenido a Tranix
        </h1>
        <p className="text-xl text-muted-foreground">
          Sistema de gestión empresarial
        </p>
        <QRGenerator />
      </div>
    </div>
  )
}

function QRGenerator() {
  const [image, setImage] = useState<string | null>(null)
  const [qrCode, setQrCode] = useState<QRCodeStyling | null>(null)
  const qrRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (qrRef.current) {
      const qr = new QRCodeStyling({
        width: 300,
        height: 300,
        data: 'https://tranix.com', // Cambia esto por el dato que quieras en el QR
        image: image || undefined,
        dotsOptions: {
          color: '#000000',
          type: 'rounded'
        },
        backgroundOptions: {
          color: '#ffffff',
        },
        imageOptions: {
          crossOrigin: 'anonymous',
          margin: 20
        }
      })
      qr.append(qrRef.current)
      setQrCode(qr)
    }
  }, [image])

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onload = (e) => {
        setImage(e.target?.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <input
        type="file"
        accept="image/*"
        onChange={handleImageUpload}
        className="file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
      />
      <div ref={qrRef} />
    </div>
  )
}
