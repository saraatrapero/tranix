"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

export default function LoginSistemaRedirect() {
  const router = useRouter()
  
  useEffect(() => {
    router.replace("/login-simple")
  }, [router])
  
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <p>Redirigiendo...</p>
      </div>
    </div>
  )
}
