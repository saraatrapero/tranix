"use server"
import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { exigirModulo } from "@/lib/auth-helpers"
import { infoServicio } from "@/lib/servicio-albaran"
import { tokenFirmaAlbaran, estadoTokenFirma } from "@/lib/session"
import { accesoFirma, msgAcceso } from "@/lib/firma-acceso"
import { createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import { getUsuarioActual } from "@/lib/auth-helpers"
import { registrarEventoFirma, huellaContenidoAlbaran, sha256 } from "@/lib/firma-evidencias"

export interface Albaran {
  pedido?: any
  subalbaranes?: any[]
  id: string
  numero_albaran: string
  pedido_id: string
  tipo: "entrega" | "recogida" | "limpieza"
  fecha_emision: string
  fecha_entrega: string | null
  estado: string
  observaciones: string | null
  firma_cliente: string | null
  direccion_entrega: string
  responsable_entrega: string | null
  cliente: {
    id: string
    nombre: string
    email: string
  }
}

/**
 * Obtener todos los albaranes
 * Si el usuario tiene solo_asignados=true en facturación, solo verá sus albaranes
 */
export async function getAlbaranes(filtros?: { conductorId?: string }): Promise<any[]> {
  const __auth = await exigirModulo(["facturacion", "informes"], "ver")
  if (!__auth.ok) return []
  const supabase = createAdminClient()
  if (!supabase) {
    return []
  }

  // Verificar permisos del usuario actual
  const usuario = await getUsuarioActual()
  let conductorIdFinal = filtros?.conductorId

  // Si el usuario tiene solo_asignados en facturación, solo puede ver sus albaranes
  if (usuario?.permisos?.facturacion?.solo_asignados) {
    logger.log("[getAlbaranes] Usuario con solo_asignados, filtrando por:", usuario.id)
    conductorIdFinal = usuario.id
  }

  let query = supabase
    .from("albaranes")
    .select(`
      *,
      pedido:pedidos (
        id,
        cliente_id,
        numero_pedido,
        fecha_inicio,
        fecha_fin
      )
    `)
    .order("fecha_emision", { ascending: false })

  // Filtrar por conductor si se proporciona o si es obligatorio por permisos
  if (conductorIdFinal) {
    query = query.eq("responsable_entrega", conductorIdFinal)
  }

  const { data: albaranesData, error: albaranesError } = await query

  if (albaranesError) {
    registrarErrorServidor("[v0] Error al obtener albaranes:", albaranesError)
    return []
  }

  if (!albaranesData || albaranesData.length === 0) {
    return []
  }

  // Obtener IDs únicos de clientes desde los pedidos
  const clienteIds = albaranesData
    .map((a: any) => a.pedido?.cliente_id)
    .filter((id): id is string => Boolean(id))
    .filter((id, index, self) => self.indexOf(id) === index) // únicos

  let clientesData: any[] = []
  if (clienteIds.length > 0) {
    const { data, error: clientesError } = await supabase
      .from("clientes")
      .select("id, nombre, apellidos, email, empresa, nif")
      .in("id", clienteIds)

    if (clientesError) {
      registrarErrorServidor("[v0] Error al obtener clientes:", clientesError)
    } else {
      clientesData = data || []
    }
  }

  // Mapear albaranes con sus clientes
  const albaranes = albaranesData.map((albaran: any) => {
    const cliente = clientesData.find((c: any) => c.id === albaran.pedido?.cliente_id)

    return {
      ...albaran,
      cliente: cliente ? {
        id: cliente.id,
        nombre: cliente.nombre || "Cliente desconocido",
        apellidos: cliente.apellidos,
        email: cliente.email || "",
        empresa: cliente.empresa,
        nif: cliente.nif,
      } : {
        id: "",
        nombre: "Sin cliente",
        email: "",
      },
    }
  })

  return albaranes
}

/**
 * Obtiene albaranes con su jerarquía (incluyendo subalbaranes)
 * Filtra para mostrar solo los albaranes principales (padres) y sus hijos
 */
export async function getAlbaranesConJerarquia(filtros?: { conductorId?: string }): Promise<any[]> {
  const __auth = await exigirModulo(["facturacion", "informes"], "ver")
  if (!__auth.ok) return []
  const supabase = createAdminClient()
  if (!supabase) {
    return []
  }

  // Verificar permisos del usuario actual
  const usuario = await getUsuarioActual()
  let conductorIdFinal = filtros?.conductorId

  if (usuario?.permisos?.facturacion?.solo_asignados) {
    conductorIdFinal = usuario.id
  }

  // Obtener solo albaranes principales (no subalbaranes)
  let query = supabase
    .from("albaranes")
    .select(`
      *,
      pedido:pedidos (
        id,
        cliente_id,
        numero_pedido,
        fecha_inicio,
        fecha_fin
      ),
      subalbaranes:albaranes!albaran_padre_id (
        id,
        numero_albaran,
        tipo,
        fecha_entrega,
        estado,
        firma_cliente,
        es_subalbaran,
        numero_limpieza,
        tipo_servicio,
        direccion_entrega,
        responsable_entrega,
        observaciones
      )
    `)
    .eq("es_subalbaran", false) // Solo padres
    .order("fecha_emision", { ascending: false })

  if (conductorIdFinal) {
    query = query.eq("responsable_entrega", conductorIdFinal)
  }

  const { data: albaranesData, error: albaranesError } = await query

  if (albaranesError) {
    registrarErrorServidor("[getAlbaranesConJerarquia] Error:", albaranesError)
    return []
  }

  if (!albaranesData || albaranesData.length === 0) {
    return []
  }

  // Obtener clientes
  const clienteIds = albaranesData
    .map((a: any) => a.pedido?.cliente_id)
    .filter((id): id is string => Boolean(id))
    .filter((id, index, self) => self.indexOf(id) === index)

  let clientesData: any[] = []
  if (clienteIds.length > 0) {
    const { data, error: clientesError } = await supabase
      .from("clientes")
      .select("id, nombre, apellidos, email, empresa, nif")
      .in("id", clienteIds)

    if (!clientesError) {
      clientesData = data || []
    }
  }

  // Mapear albaranes con clientes y subalbaranes
  const albaranes = await Promise.all(albaranesData.map(async (albaran: any) => {
    const cliente = clientesData.find((c: any) => c.id === albaran.pedido?.cliente_id)

    return {
      ...albaran,
      cliente: cliente ? {
        id: cliente.id,
        nombre: cliente.nombre || "Cliente desconocido",
        apellidos: cliente.apellidos,
        email: cliente.email || "",
        empresa: cliente.empresa,
        nif: cliente.nif,
      } : {
        id: "",
        nombre: "Sin cliente",
        email: "",
      },
      // Los subalbaranes vienen en la relación
      subalbaranes: await Promise.all(
        (albaran.subalbaranes || []).map(async (sub: any) => ({ ...sub, token_firma: await tokenFirmaAlbaran(sub.id) })),
      ),
      // Token para el enlace/QR de firma pública
      token_firma: await tokenFirmaAlbaran(albaran.id),
    }
  }))

  logger.log("[getAlbaranesConJerarquia] Albaranes cargados:", albaranes.length)
  return albaranes
}

/**
 * Obtener el email del cliente asociado a un albarán
 */
/** Firma pública: vale el token del enlace o una sesión con acceso a facturación. */
async function puedeFirmar(albaranId: string, token?: string): Promise<boolean> {
  return (await accesoFirma(albaranId, token)) === "ok"
}

/** Nuevo token de 10 minutos para el QR (solo quien ya tiene acceso al albarán). */
export async function generarEnlaceFirma(albaranId: string, token?: string): Promise<{ success: boolean; token?: string; error?: string }> {
  const a = await accesoFirma(albaranId, token)
  if (a !== "ok") return { success: false, error: msgAcceso(a) }
  const u = await getUsuarioActual().catch(() => null)
  await registrarEventoFirma(albaranId, "enlace_emitido", u ? [u.nombre, u.apellidos].filter(Boolean).join(" ") || u.username : "aplicación")
  return { success: true, token: await tokenFirmaAlbaran(albaranId) }
}

/** El cliente pide otro enlace: se avisa al conductor asignado (el enlace debe ser genuino, aunque haya caducado). */
export async function avisarConductorFirma(albaranId: string, token?: string): Promise<{ success: boolean; error?: string }> {
  if ((await estadoTokenFirma(albaranId, token, 0)) === "invalido") return { success: false, error: "Enlace de firma no válido" }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Base de datos no disponible" }
  const { data: a } = await supabase.from("albaranes").select("id, numero_albaran, responsable_entrega, firma_cliente, pedido:pedidos(cliente_id, cliente_nombre)").eq("id", albaranId).maybeSingle()
  if (!a) return { success: false, error: "Albarán no encontrado" }
  if (a.firma_cliente) return { success: false, error: "Este albarán ya está firmado" }
  if (!a.responsable_entrega) return { success: false, error: "Este albarán no tiene conductor asignado. Contacta con la empresa." }
  const hace5 = new Date(Date.now() - 5 * 60000).toISOString()
  const { data: reciente } = await supabase.from("avisos_conductor").select("id").eq("albaran_id", albaranId).eq("tipo", "firma_caducada").gte("created_at", hace5).limit(1)
  if (reciente && reciente.length > 0) return { success: true }
  let cliente = (a.pedido as any)?.cliente_nombre || ""
  if (!cliente && (a.pedido as any)?.cliente_id) {
    const { data: c } = await supabase.from("clientes").select("nombre, apellidos, empresa").eq("id", (a.pedido as any).cliente_id).maybeSingle()
    cliente = c ? `${c.nombre || ""} ${c.apellidos || ""}`.trim() || c.empresa || "" : ""
  }
  const { error } = await supabase.from("avisos_conductor").insert([
    {
      albaran_id: albaranId,
      conductor_id: a.responsable_entrega,
      tipo: "firma_caducada",
      mensaje: `${cliente || "El cliente"} ha solicitado otra vez la firma del albarán ${a.numero_albaran} porque el enlace ha caducado.`,
    },
  ])
  if (error) {
    const falta = error.code === "42P01" || /does not exist|schema cache/i.test(error.message || "")
    return { success: false, error: falta ? "Falta crear la tabla de avisos (script 61). Pide un enlace nuevo al conductor." : "No se pudo avisar al conductor" }
  }
  return { success: true }
}

/** Estado actual de un albarán para la pantalla del QR: si está firmado, observaciones y fotos. */
export async function getEstadoAlbaranFirma(albaranId: string, token?: string): Promise<{
  success: boolean
  error?: string
  numero?: string
  tipo?: string
  estado?: string
  firmado?: boolean
  firmante?: string
  fechaHora?: string
  observaciones?: string
  fotos?: string[]
}> {
  const acceso = await accesoFirma(albaranId, token)
  if (acceso !== "ok") return { success: false, error: msgAcceso(acceso) }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Base de datos no disponible" }
  const { data: a, error } = await supabase
    .from("albaranes")
    .select("numero_albaran, tipo, estado, observaciones, firma_cliente, foto_entrega")
    .eq("id", albaranId)
    .maybeSingle()
  if (error || !a) return { success: false, error: "Albarán no encontrado" }
  if (!a.firma_cliente) await registrarEventoFirma(albaranId, "enlace_abierto", "cliente (enlace/QR)")
  let f: any = null
  try {
    f = a.firma_cliente ? JSON.parse(a.firma_cliente) : null
  } catch {
    f = a.firma_cliente ? {} : null
  }
  const fotos = [...new Set([...(Array.isArray(f?.fotos) ? f.fotos : []), ...(a.foto_entrega ? [a.foto_entrega] : [])])].filter((u: any) => typeof u === "string" && /^https?:\/\//.test(u))
  return {
    success: true,
    numero: a.numero_albaran,
    tipo: a.tipo,
    estado: a.estado,
    firmado: !!a.firma_cliente,
    firmante: f?.nombre || undefined,
    fechaHora: f?.fechaHora || undefined,
    observaciones: a.observaciones || undefined,
    fotos,
  }
}

export async function getClienteEmailByAlbaran(albaranId: string, token?: string): Promise<{ success: boolean; email?: string; nombreCliente?: string; error?: string }> {
  const acceso = await accesoFirma(albaranId, token)
  if (acceso !== "ok") {
    return { success: false, error: msgAcceso(acceso) }
  }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Base de datos no disponible" }
  }

  try {
    // Obtener el albarán con su pedido
    const { data: albaran, error: albaranError } = await supabase
      .from("albaranes")
      .select(`
        id,
        pedido:pedidos (
          id,
          cliente_id
        )
      `)
      .eq("id", albaranId)
      .single()

    if (albaranError || !albaran) {
      registrarErrorServidor("[getClienteEmailByAlbaran] Error al obtener albarán:", albaranError)
      return { success: false, error: "Albarán no encontrado" }
    }

    const clienteId = (albaran.pedido as any)?.cliente_id
    if (!clienteId) {
      return { success: false, error: "El albarán no tiene cliente asociado" }
    }

    // Obtener el cliente
    const { data: cliente, error: clienteError } = await supabase
      .from("clientes")
      .select("id, nombre, apellidos, email, empresa")
      .eq("id", clienteId)
      .single()

    if (clienteError || !cliente) {
      registrarErrorServidor("[getClienteEmailByAlbaran] Error al obtener cliente:", clienteError)
      return { success: false, error: "Cliente no encontrado" }
    }

    const nombreCliente = cliente.empresa 
      ? cliente.empresa 
      : `${cliente.nombre || ''} ${cliente.apellidos || ''}`.trim()

    return { 
      success: true, 
      email: cliente.email || undefined,
      nombreCliente: nombreCliente || "Cliente"
    }
  } catch (error) {
    registrarErrorServidor("[getClienteEmailByAlbaran] Error:", error)
    return { success: false, error: "Error al obtener datos del cliente" }
  }
}

export async function updateAlbaranFirma(
  albaranId: string,
  firmaData: {
    nombre: string
    dni: string
    firma: string
    observaciones?: string
    fotos?: string[] // Array de fotos en base64
    /** El firmante ha marcado la casilla de consentimiento */
    consentimiento?: boolean
  },
  token?: string,
): Promise<void> {
  const acceso = await accesoFirma(albaranId, token, true)
  if (acceso !== "ok") {
    throw new Error(msgAcceso(acceso))
  }
  logger.log('[updateAlbaranFirma] Iniciando actualización:', {
    albaranId,
    nombre: firmaData.nombre,
    dni: firmaData.dni,
    tieneObservaciones: !!firmaData.observaciones,
    firmaLength: firmaData.firma?.length || 0,
    numFotos: firmaData.fotos?.length || 0
  })

  const supabase = createAdminClient()
  if (!supabase) {
    registrarErrorServidor('[updateAlbaranFirma] Supabase no configurado')
    throw new Error("Supabase no configurado")
  }

  if (!firmaData.consentimiento) throw new Error("El firmante debe aceptar el consentimiento para firmar")

  // Un albarán firmado queda bloqueado
  const { data: previo } = await supabase.from("albaranes").select("firma_cliente").eq("id", albaranId).maybeSingle()
  if (previo?.firma_cliente) throw new Error("Este albarán ya está firmado")

  // Subir fotos al storage si existen
  let fotosUrls: string[] = []
  if (firmaData.fotos && firmaData.fotos.length > 0) {
    for (let i = 0; i < firmaData.fotos.length; i++) {
      const fotoBase64 = firmaData.fotos[i]
      // Foto ya subida (URL): se conserva tal cual, no se vuelve a subir
      if (/^https?:\/\//.test(fotoBase64)) {
        fotosUrls.push(fotoBase64)
        continue
      }
      const base64Data = fotoBase64.replace(/^data:image\/\w+;base64,/, '')
      const buffer = Buffer.from(base64Data, 'base64')
      const fileName = `albaranes/${albaranId}/foto_${Date.now()}_${i}.jpg`
      
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('imagenes')
        .upload(fileName, buffer, {
          contentType: 'image/jpeg',
          upsert: true
        })
      
      if (uploadError) {
        registrarErrorServidor('[updateAlbaranFirma] Error subiendo foto:', uploadError)
      } else {
        const { data: { publicUrl } } = supabase.storage
          .from('imagenes')
          .getPublicUrl(fileName)
        fotosUrls.push(publicUrl)
      }
    }
  }

  const ahora = new Date()
  const fechaHoraLegible = ahora.toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })

  const { consentimiento, ...firmaGuardar } = firmaData
  const updateData: any = {
    firma_cliente: JSON.stringify({
      ...firmaGuardar,
      fotos: fotosUrls.length > 0 ? fotosUrls : undefined,
      foto: fotosUrls.length > 0 ? fotosUrls[0] : undefined, // Primera foto para mostrar en PDF
      timestamp: ahora.toISOString(),
      fechaHora: fechaHoraLegible
    }),
    estado: "entregado",
    fecha_entrega: ahora.toISOString().split("T")[0],
  }

  // Si hay fotos, guardar la primera como foto_entrega y la fecha
  if (fotosUrls.length > 0) {
    updateData.foto_entrega = fotosUrls[0]
    updateData.foto_fecha = new Date().toISOString()
  }

  // Si hay observaciones, actualizarlas
  if (firmaData.observaciones !== undefined) {
    updateData.observaciones = firmaData.observaciones
  }

  logger.log('[updateAlbaranFirma] Datos a actualizar:', {
    ...updateData,
    firma_cliente: `${updateData.firma_cliente.substring(0, 100)}...` // Solo mostrar inicio
  })

  const { data, error } = await supabase
    .from("albaranes")
    .update(updateData)
    .eq("id", albaranId)
    .select()

  if (error) {
    registrarErrorServidor("[updateAlbaranFirma] Error de Supabase:", error)
    throw new Error(`Error al actualizar firma: ${error.message}`)
  }

  logger.log('[updateAlbaranFirma] Actualización exitosa:', data)

  // Evidencias de firma: consentimiento, firma (con huellas) y cierre del expediente
  const firmante = firmaData.nombre
  if (consentimiento) await registrarEventoFirma(albaranId, "consentimiento_aceptado", firmante)
  await registrarEventoFirma(albaranId, "firma_registrada", firmante, {
    metodo: "firma manuscrita (dibujada)",
    firmante,
    documento_identidad: firmaData.dni,
    firma_sha256: sha256(firmaData.firma || ""),
    contenido_sha256: await huellaContenidoAlbaran(albaranId),
    marca_tiempo_cliente: ahora.toISOString(),
  })
  await registrarEventoFirma(albaranId, "expediente_completado", "sistema")
  
  // Revalidar para que el cambio se refleje inmediatamente
  revalidatePath('/facturacion')
  revalidatePath('/facturacion/albaranes')
}

// Actualizar datos generales de un albarán
export async function updateAlbaran(id: string, data: {
  numero_albaran?: string
  tipo?: "entrega" | "recogida" | "limpieza"
  fecha_emision?: string
  fecha_entrega?: string
  direccion_entrega?: string
  responsable_entrega?: string
  observaciones?: string
  estado?: string
}) {
  const __auth = await exigirModulo(["facturacion"], "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    logger.log('[updateAlbaran] Actualizando albarán:', id, data)

    const { data: result, error } = await supabase
      .from("albaranes")
      .update(data)
      .eq("id", id)
      .select()
      .single()

    if (error) {
      registrarErrorServidor('[updateAlbaran] Error actualizando albarán:', error)
      throw error
    }

    logger.log('[updateAlbaran] Albarán actualizado exitosamente:', result)
    
    // Revalidar rutas
    revalidatePath('/facturacion')
    revalidatePath('/facturacion/albaranes')
    revalidatePath(`/facturacion/albaran/editar/${id}`)
    
    return { success: true, data: result }
  } catch (error: any) {
    registrarErrorServidor('[updateAlbaran] Error:', error.message || error)
    return { success: false, error: error.message || "Error al actualizar albarán" }
  }
}

export async function createAlbaran(formData: {
  numero_albaran: string
  pedido_id: string
  tipo: "entrega" | "recogida" | "limpieza"
  fecha_emision: string
  fecha_entrega: string
  /** true: servicio "sin definir", la fecha se pone más adelante desde Servicios */
  fecha_pendiente?: boolean
  direccion_entrega: string
  responsable_entrega: string
  observaciones?: string
  estado?: string
}) {
  const __auth = await exigirModulo(["facturacion"], "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    logger.log("[v0] Creando albarán:", formData)

    if (!formData.pedido_id || formData.pedido_id.length < 36) {
      return { success: false, error: "ID de pedido inválido" }
    }

    // Validar tipo
    if (!["entrega", "recogida", "limpieza"].includes(formData.tipo)) {
      return { success: false, error: "Tipo de albarán inválido. Debe ser 'entrega', 'recogida' o 'limpieza'" }
    }

    const { data, error } = await supabase
      .from("albaranes")
      .insert([
        {
          numero_albaran: formData.numero_albaran,
          pedido_id: formData.pedido_id,
          tipo: formData.tipo,
          fecha_emision: formData.fecha_emision,
          fecha_entrega: formData.fecha_pendiente ? null : formData.fecha_entrega,
          ...(formData.fecha_pendiente ? { fecha_pendiente: true } : {}),
          direccion_entrega: formData.direccion_entrega,
          responsable_entrega: formData.responsable_entrega,
          observaciones: formData.observaciones,
          estado: formData.estado || "pendiente",
        },
      ])
      .select()
      .single()

    if (error) {
      registrarErrorServidor("[v0] Error creando albarán:", error.message)
      throw error
    }

    logger.log("[v0] Albarán creado exitosamente:", data)
    
    // Revalidar rutas para que aparezcan inmediatamente
    revalidatePath('/facturacion')
    revalidatePath('/facturacion/nueva-factura')
    
    return { success: true, data }
  } catch (error: any) {
    registrarErrorServidor("[v0] Error creando albarán:", error.message || error)
    return { success: false, error: error.message || "Error al crear albarán" }
  }
}

// Obtener albaranes de un pedido específico
export async function getAlbaranesByPedido(pedidoId: string): Promise<any[]> {
  const __auth = await exigirModulo(["facturacion", "pedidos"], "ver")
  if (!__auth.ok) return []
  const supabase = createAdminClient()
  if (!supabase) {
    return []
  }

  const { data: albaranesData, error: albaranesError } = await supabase
    .from("albaranes")
    .select("*")
    .eq("pedido_id", pedidoId)
    .order("tipo", { ascending: true }) // entrega antes que recogida

  if (albaranesError) {
    registrarErrorServidor("[v0] Error al obtener albaranes del pedido:", albaranesError)
    return []
  }

  return albaranesData || []
}


export interface PlanLimpieza {
  frecuencia: string
  fechas: string[]
  cantidad: number
}

/**
 * Deja los servicios de limpieza del pedido con su fecha de realización según el plan elegido
 * (o "sin definir" para fijarla más adelante en Servicios).
 * Si la función SQL no ha creado las limpiezas (hay versiones que no crean subalbaranes), se crean aquí.
 */
async function aplicarPlanLimpieza(supabase: any, pedidoId: string, planArg?: PlanLimpieza) {
  try {
    let plan = planArg
    if (!plan) {
      const { data: extras } = await supabase.from("extras_pedido").select("*").eq("pedido_id", pedidoId)
      const e = (extras || []).find((x: any) => x.limpieza_frecuencia)
      if (e) plan = { frecuencia: String(e.limpieza_frecuencia), fechas: ((e.limpieza_fechas as any[]) || []).map((f) => String(f).slice(0, 10)), cantidad: Number(e.cantidad) || 0 }
    }
    if (!plan) return
    const fechas = [...plan.fechas].sort()
    const sinDefinir = plan.frecuencia === "sin_definir"
    const cantidad = sinDefinir ? Math.max(plan.cantidad || 1, 1) : fechas.length
    if (cantidad < 1) return

    const { data: todos } = await supabase.from("albaranes").select("*").eq("pedido_id", pedidoId)
    const lista: any[] = todos || []
    const limpiezas = lista
      .filter((a) => a.es_subalbaran === true && infoServicio(a).clave === "limpieza")
      .sort((a, b) => (a.numero_limpieza ?? 999) - (b.numero_limpieza ?? 999) || String(a.numero_albaran).localeCompare(String(b.numero_albaran), undefined, { numeric: true }))
    const padre = lista.find((a) => a.tipo === "entrega" && a.es_subalbaran !== true)
    const etiqueta = plan.frecuencia === "fecha" ? "fecha concreta" : plan.frecuencia.replace("_", " ")

    for (let i = 0; i < cantidad; i++) {
      const obs = `Limpieza #${i + 1} · ${etiqueta}`
      const fecha = sinDefinir ? null : fechas[i]
      const existente = limpiezas[i]
      if (existente) {
        const cambios: any = { fecha_entrega: fecha, observaciones: obs }
        if (sinDefinir) cambios.fecha_pendiente = true
        const { error } = await supabase.from("albaranes").update(cambios).eq("id", existente.id)
        if (error && sinDefinir) await supabase.from("albaranes").update({ fecha_entrega: null, observaciones: obs }).eq("id", existente.id)
      } else if (padre) {
        const fila: any = {
          numero_albaran: `${padre.numero_albaran}-L${i + 1}`,
          pedido_id: pedidoId,
          tipo: "limpieza",
          fecha_emision: new Date().toISOString(),
          fecha_entrega: fecha,
          direccion_entrega: padre.direccion_entrega || "Direccion no especificada",
          estado: "pendiente",
          observaciones: obs,
          es_subalbaran: true,
          albaran_padre_id: padre.id,
          numero_limpieza: i + 1,
          tipo_servicio: "limpieza",
          responsable_entrega: padre.responsable_entrega || null,
        }
        if (sinDefinir) fila.fecha_pendiente = true
        let { error } = await supabase.from("albaranes").insert(fila)
        if (error && sinDefinir) {
          delete fila.fecha_pendiente
          ;({ error } = await supabase.from("albaranes").insert(fila))
        }
        if (error) logger.warn("[Albaranes] No se pudo crear la limpieza", i + 1, error.message)
      }
    }
  } catch (e) {
    logger.warn("[Albaranes] No se pudo aplicar el plan de limpieza:", e)
  }
}

// Crear albaranes de entrega y recogida para un pedido
export async function crearAlbaranesPedido(pedidoId: string, pedidoData: any, planLimpieza?: PlanLimpieza) {
  const __auth = await exigirModulo(["facturacion", "pedidos"], "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  logger.log("[Albaranes] ===== crearAlbaranesPedido() LLAMADO =====", {
    pedidoId,
    fecha_inicio: pedidoData.fecha_inicio,
    fecha_fin: pedidoData.fecha_fin,
  })
  
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Verificar que no existan ya albaranes para este pedido
    const { data: albaranesExistentes, error: checkError } = await supabase
      .from("albaranes")
      .select("id, tipo")
      .eq("pedido_id", pedidoId)
    
    if (checkError) {
      registrarErrorServidor("[Albaranes] Error verificando albaranes existentes:", checkError)
    } else if (albaranesExistentes && albaranesExistentes.length > 0) {
      logger.warn("[Albaranes] ⚠️ Ya existen albaranes para este pedido:", albaranesExistentes)
      return { 
        success: false, 
        error: `Ya existen ${albaranesExistentes.length} albaranes para este pedido` 
      }
    }

    // Verificar que el pedido tenga items
    const { data: itemsPedido, error: itemsError } = await supabase
      .from("items_pedido")
      .select("*")
      .eq("pedido_id", pedidoId)
    
    logger.log("[Albaranes] Items del pedido encontrados:", {
      pedido_id: pedidoId,
      num_items: itemsPedido?.length || 0,
      error: itemsError
    })
    
    if (!itemsPedido || itemsPedido.length === 0) {
      logger.warn("[Albaranes] ⚠️ ADVERTENCIA: El pedido no tiene items en items_pedido")
    }

    // Usar la función SQL que crea albaranes + subalbaranes para TODOS los extras.
    // Si la función no existe en la base de datos (error PGRST202 / 404), hacemos
    // un fallback a la implementación antigua `crear_albaranes_con_limpiezas`.
    logger.log("[Albaranes] Llamando a crear_albaranes_completos()...")

    let resultado: any = null
    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc('crear_albaranes_completos', { pedido_uuid: pedidoId })

      if (rpcError) {
        // Lanzamos para entrar en el catch y ejecutar fallback
        logger.warn("[Albaranes] crear_albaranes_completos RPC error:", rpcError)
        throw rpcError
      }

      resultado = rpcData
    } catch (rpcErr: any) {
      // Probablemente la función no está aplicada en Supabase. Intentar fallback
      logger.warn("[Albaranes] Fallback: intentar crear_albaranes_con_limpiezas(), error:", rpcErr?.message || rpcErr)

      const { data: fallbackData, error: fallbackError } = await supabase.rpc('crear_albaranes_con_limpiezas', { pedido_uuid: pedidoId })

      if (fallbackError) {
        registrarErrorServidor("[Albaranes] ❌ Tanto crear_albaranes_completos como crear_albaranes_con_limpiezas fallaron:", fallbackError)
        // Re-throw para que el catch exterior lo capture y retorne error al cliente
        throw fallbackError
      }

      resultado = fallbackData
      logger.log("[Albaranes] ✅ Fallback a crear_albaranes_con_limpiezas exitoso:", resultado)
    }

    logger.log("[Albaranes] ✅ Albaranes creados:", resultado)

    // El resultado puede venir como array (rpc devuelve rows) o como objeto
    const albaranesCreados = Array.isArray(resultado) ? resultado[0] : resultado
    
    logger.log("[Albaranes] Desglose de albaranes creados:", {
      entrega_id: albaranesCreados.albaran_entrega_id,
      recogida_id: albaranesCreados.albaran_recogida_id,
      subalbaranes: albaranesCreados.subalbaranes_ids,
      total_subalbaranes: albaranesCreados.total_subalbaranes || 0
    })

    // Fechas de las limpiezas según el plan elegido en el pedido
    await aplicarPlanLimpieza(supabase, pedidoId, planLimpieza)

    // Actualizar el estado del pedido para evitar duplicados
    logger.log("[Albaranes] Actualizando estado del pedido a 'confirmado'...")
    const { error: updateError } = await supabase
      .from("pedidos")
      .update({ estado: "confirmado" })
      .eq("id", pedidoId)

    if (updateError) {
      registrarErrorServidor("[Albaranes] ⚠️ Error actualizando estado del pedido:", updateError)
    } else {
      logger.log("[Albaranes] ✅ Estado del pedido actualizado a 'confirmado'")
    }

    // Obtener los albaranes completos para retornarlos
    const { data: albaranEntrega } = await supabase
      .from("albaranes")
      .select("*")
      .eq("id", albaranesCreados.albaran_entrega_id)
      .single()

    const { data: albaranRecogida } = await supabase
      .from("albaranes")
      .select("*")
      .eq("id", albaranesCreados.albaran_recogida_id)
      .single()

    const { data: subalbaranes } = await supabase
      .from("albaranes")
      .select("*")
      .in("id", albaranesCreados.subalbaranes_ids || [])

    logger.log("[Albaranes] ✅ TODOS LOS ALBARANES CREADOS EXITOSAMENTE", {
      entrega_id: albaranesCreados.albaran_entrega_id,
      recogida_id: albaranesCreados.albaran_recogida_id,
      subalbaranes_count: subalbaranes?.length || 0,
      pedido_id: pedidoId
    })
    
    // Revalidar rutas para reflejar los nuevos albaranes
    revalidatePath('/facturacion')
    revalidatePath('/facturacion/albaranes')
    revalidatePath('/facturacion/nueva-factura')
    revalidatePath(`/pedidos/${pedidoId}`)
    
    return {
      success: true,
      data: {
        entrega: albaranEntrega,
        recogida: albaranRecogida,
        subalbaranes: subalbaranes || [],
      },
    }
  } catch (error: any) {
    registrarErrorServidor("[Albaranes] ❌ Error creando albaranes del pedido:", error.message || error)
    return { success: false, error: error.message || "Error al crear albaranes" }
  }
}

/**
 * Obtener subalbaranes y albaranes disponibles para facturar.
 * Solo devuelve albaranes que:
 * - Están firmados (firma_cliente IS NOT NULL)
 * - No han sido facturados (no están en facturas_albaranes)
 */
export async function getSubalbaranesParaFacturar(filtros?: { clienteId?: string }): Promise<any[]> {
  const __auth = await exigirModulo(["facturacion"], "ver")
  if (!__auth.ok) return []
  const supabase = createAdminClient()
  if (!supabase) {
    return []
  }

  try {
    // Obtener IDs de albaranes ya facturados
    const { data: facturados } = await supabase
      .from("facturas_albaranes")
      .select("albaran_id")
    
    const idsFacturados = facturados?.map(f => f.albaran_id) || []

    // Query de albaranes disponibles (firmados y no facturados)
    let query = supabase
      .from("albaranes")
      .select(`
        *,
        pedido:pedidos (
          id,
          cliente_id,
          numero_pedido,
          fecha_inicio,
          fecha_fin
        ),
        albaran_padre:albaranes!albaran_padre_id (
          id,
          numero_albaran,
          tipo
        )
      `)
      .not("firma_cliente", "is", null)
      .order("fecha_emision", { ascending: false })

    // Excluir los ya facturados
    if (idsFacturados.length > 0) {
      query = query.not("id", "in", `(${idsFacturados.join(',')})`)
    }

    const { data: albaranesData, error: albaranesError } = await query

    if (albaranesError) {
      registrarErrorServidor("[v0] Error al obtener albaranes:", albaranesError)
      return []
    }

    if (!albaranesData || albaranesData.length === 0) {
      return []
    }

    // Obtener IDs únicos de clientes desde los pedidos
    const clienteIds = albaranesData
      .map((a: any) => a.pedido?.cliente_id)
      .filter((id): id is string => Boolean(id))
      .filter((id, index, self) => self.indexOf(id) === index) // únicos

    let clientesData: any[] = []
    if (clienteIds.length > 0) {
      const { data, error: clientesError } = await supabase
        .from("clientes")
        .select("id, nombre, apellidos, email, empresa, nif")
        .in("id", clienteIds)

      if (clientesError) {
        registrarErrorServidor("[v0] Error al obtener clientes:", clientesError)
      } else {
        clientesData = data || []
      }
    }

    // Mapear albaranes con sus clientes
    const albaranesConCliente = albaranesData.map((albaran: any) => {
      const cliente = clientesData.find((c: any) => c.id === albaran.pedido?.cliente_id)

      return {
        ...albaran,
        cliente: cliente ? {
          id: cliente.id,
          nombre: cliente.nombre || "Cliente desconocido",
          apellidos: cliente.apellidos,
          email: cliente.email || "",
          empresa: cliente.empresa,
          nif: cliente.nif,
        } : {
          id: "",
          nombre: "Sin cliente",
          email: "",
        },
      }
    })

    // Filtrar por cliente si se especifica
    if (filtros?.clienteId) {
      return albaranesConCliente.filter(s => s.pedido?.cliente_id === filtros.clienteId)
    }

    return albaranesConCliente
  } catch (error: any) {
    registrarErrorServidor("[v0] Error en getSubalbaranesParaFacturar:", error)
    return []
  }
}

export async function getAlbaranesByResponsable(responsable: string): Promise<any[]> {
  const __auth = await exigirModulo(["facturacion", "pedidos"], "ver")
  if (!__auth.ok) return []
  const supabase = createAdminClient()
  if (!supabase) {
    return []
  }

  const { data: albaranesData, error: albaranesError } = await supabase
    .from("albaranes")
    .select("*")
    .eq("responsable_entrega", responsable)
    .order("fecha_emision", { ascending: false })

  if (albaranesError) {
    registrarErrorServidor("[v0] Error al obtener albaranes por responsable:", albaranesError)
    return []
  }

  if (!albaranesData || albaranesData.length === 0) {
    return []
  }

  const pedidoIds = albaranesData.map((a: any) => a.pedido_id).filter(Boolean)

  if (pedidoIds.length === 0) {
    return albaranesData.map((albaran: any) => ({
      ...albaran,
      cliente: {
        id: "",
        nombre: "Sin cliente",
        email: "",
      },
    }))
  }

  const { data: pedidosData, error: pedidosError } = await supabase
    .from("pedidos")
    .select("id, cliente_id")
    .in("id", pedidoIds)

  if (pedidosError) {
    registrarErrorServidor("[v0] Error al obtener pedidos:", pedidosError)
  }

  const clienteIds = (pedidosData || []).map((p: any) => p.cliente_id).filter(Boolean)

  let clientesData: any[] = []
  if (clienteIds.length > 0) {
    const { data, error: clientesError } = await supabase
      .from("clientes")
      .select("id, nombre, email")
      .in("id", clienteIds)

    if (clientesError) {
      registrarErrorServidor("[v0] Error al obtener clientes:", clientesError)
    } else {
      clientesData = data || []
    }
  }

  const albaranes = albaranesData.map((albaran: any) => {
    const pedido = pedidosData?.find((p: any) => p.id === albaran.pedido_id)
    const cliente = clientesData.find((c: any) => c.id === pedido?.cliente_id)

    return {
      ...albaran,
      cliente: {
        id: cliente?.id || "",
        nombre: cliente?.nombre || "Cliente desconocido",
        email: cliente?.email || "",
      },
    }
  })

  return albaranes
}
