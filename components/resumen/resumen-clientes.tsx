"use client"

import { getClientes } from "@/app/actions/clientes-actions"
import { getPedidos } from "@/app/actions/pedidos-actions"
import { ResumenPlegable, KpiGrid, Kpi, Bloque, Fila, Dos, num, dia, eur0, hoyISO, topPor } from "@/components/comunes/resumen-modulo"

async function cargar() {
  const [c, p]: any[] = await Promise.all([getClientes(), getPedidos().catch(() => null)])
  const cs: any[] = c?.data || []
  const ps: any[] = (p?.data || []).filter((x: any) => x.estado !== "cancelado")
  const hace30 = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)
  const anio = hoyISO().slice(0, 4)
  const delAnio = ps.filter((x) => dia(x.fecha_inicio).slice(0, 4) === anio)
  const nombres = new Set(ps.map((x) => String(x.cliente_nombre || x.cliente || "").trim().toLowerCase()).filter(Boolean))
  const nombreDe = (x: any) => `${x.nombre || ""} ${x.apellidos || ""}`.trim().toLowerCase()
  return {
    total: cs.length,
    empresas: cs.filter((x) => (x.empresa || "").trim()).length,
    nuevos: cs.filter((x) => dia(x.created_at) >= hace30).length,
    sinEmail: cs.filter((x) => !(x.email || "").trim()).length,
    sinTelefono: cs.filter((x) => !(x.telefono || "").trim()).length,
    sinNif: cs.filter((x) => !(x.nif || x.id_fiscal || "").trim()).length,
    sinActividad: cs.filter((x) => !nombres.has(nombreDe(x)) && !nombres.has(String(x.empresa || "").trim().toLowerCase())).length,
    top: topPor(delAnio, (x) => x.cliente_nombre || x.cliente, (x) => num(x.total)),
    incompletos: cs.filter((x) => !(x.email || "").trim() && !(x.telefono || "").trim()).slice(0, 8),
  }
}

export function ResumenClientes() {
  return (
    <ResumenPlegable cargar={cargar}>
      {(d) => (
        <>
          <KpiGrid>
            <Kpi titulo="Clientes" valor={d.total} nota={`${d.empresas} empresas · ${d.total - d.empresas} particulares`} />
            <Kpi titulo="Nuevos (30 días)" valor={d.nuevos} />
            <Kpi titulo="Sin pedidos" valor={d.sinActividad} nota="No aparecen en ningún pedido" tono={d.sinActividad ? "aviso" : undefined} />
            <Kpi titulo="Sin NIF/CIF" valor={d.sinNif} tono={d.sinNif ? "aviso" : "ok"} nota="Necesario para facturar" />
            <Kpi titulo="Sin email" valor={d.sinEmail} tono={d.sinEmail ? "aviso" : "ok"} />
            <Kpi titulo="Sin teléfono" valor={d.sinTelefono} tono={d.sinTelefono ? "aviso" : "ok"} />
          </KpiGrid>
          <Dos>
            <Bloque titulo="Más importe en pedidos este año" vacio={d.top.length ? undefined : "Sin datos."}>
              {d.top.map((c) => (
                <Fila key={c.nombre} izq={`${c.nombre} (${c.n})`} der={eur0(c.total)} />
              ))}
            </Bloque>
            <Bloque titulo="Sin email ni teléfono" vacio={d.incompletos.length ? undefined : "Todos tienen algún contacto."}>
              {d.incompletos.map((c: any) => (
                <Fila key={c.id} izq={c.nombre || c.empresa || "Sin nombre"} />
              ))}
            </Bloque>
          </Dos>
        </>
      )}
    </ResumenPlegable>
  )
}
