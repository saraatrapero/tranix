"use client"

import * as React from "react"
import { X } from "lucide-react"
import { cn } from "@/lib/utils"

export type ToastActionElement = React.ReactElement

export interface ToastProps {
  id: string
  title?: string
  description?: string
  variant?: "default" | "success" | "error" | "warning" | "destructive"
  duration?: number
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

const variantStyles = {
  default: "bg-white dark:bg-gray-900 border-border",
  success: "bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800 text-green-900 dark:text-green-100",
  error: "bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100",
  // "destructive" lo usa mucho codigo existente: mismo aspecto que "error" (antes no tenia estilo)
  destructive: "bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100",
  warning: "bg-yellow-50 dark:bg-yellow-950 border-yellow-200 dark:border-yellow-800 text-yellow-900 dark:text-yellow-100",
}

export function Toast({
  id,
  title,
  description,
  variant = "default",
  onClose,
}: ToastProps & { onClose: (id: string) => void }) {
  React.useEffect(() => {
    const timer = setTimeout(() => {
      onClose(id)
    }, 5000)

    return () => clearTimeout(timer)
  }, [id, onClose])

  return (
    <div className={cn("pointer-events-auto w-full max-w-sm rounded-lg border p-4 shadow-lg", variantStyles[variant])}>
      <div className="flex items-start gap-3">
        <div className="flex-1">
          {title && <div className="font-semibold">{title}</div>}
          {description && <div className="text-sm mt-1">{description}</div>}
        </div>
        <button onClick={() => onClose(id)} className="rounded-md p-1 hover:bg-black/5 transition-colors">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

export function ToastContainer({
  toasts,
  onClose,
}: {
  toasts: ToastProps[]
  onClose: (id: string) => void
}) {
  return (
    <div className="fixed bottom-0 right-0 z-[100000] p-4 space-y-4 pointer-events-none">
      {toasts.map((toast) => (
        <Toast key={toast.id} {...toast} onClose={onClose} />
      ))}
    </div>
  )
}
