/**
 * Utilidad para logs condicionales basados en el entorno
 * Previene logs innecesarios en producción
 */

const isDevelopment = process.env.NODE_ENV === 'development'
const isDebugMode = process.env.NEXT_PUBLIC_DEBUG === 'true'

export const logger = {
  log: (...args: any[]) => {
    if (isDevelopment || isDebugMode) {
      console.log(...args)
    }
  },
  
  error: (...args: any[]) => {
    // Los errores siempre se loguean
    console.error(...args)
  },
  
  warn: (...args: any[]) => {
    if (isDevelopment || isDebugMode) {
      console.warn(...args)
    }
  },
  
  debug: (...args: any[]) => {
    if (isDebugMode) {
      console.debug(...args)
    }
  },
}
