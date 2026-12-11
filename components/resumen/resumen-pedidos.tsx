"use client"

import { getPedidos } from "@/app/actions/pedidos-actions"
import { ResumenPlegable, KpiGrid, Kpi, Bloque, Fila, Dos, num, dia, eur0, fechaES, hoyISO, masDias, topPor } from "@/components/comunes/resumen-modulo"

const nombreCliente = (p: any) => p.cliente_nombre || p.cliente || "Sin cliente"

async function cargar() {
  const r: any = await getPedidos()
  const ps: any[] = r?.data || []
  const hoy = hoyISO()
  const activos = ps.filter((p) => !["completado", "cancelado"].includes(p.estado))
  const suma = (l: any[]) => l.reduce((s, p) => s + num(p.total), 0)
  const mes = hoy.slice(0, 7)
  const anio = hoy.slice(0, 4)
  const validos = ps.filter((p) => p.estado !== "cancelado")
  return {
    total: ps.length,
    activos,
    importeActivos: suma(activos),
    enServicio: ps.filter((p) => p.estado === "en_servicio"),
    pendientesPago: ps.filter((p) => p.estado === "pendiente_pago_anticipado"),
    completadosMes: ps.filter((p) => p.estado === "completado" && dia(p.fecha_fin).slice(0, 7) === mes),
    totalAnio: suma(validos.filter((p) => dia(p.fecha_inicio).slice(0, 4) === anio)),
    entregas: activos.filter((p) => dia(p.fecha_inicio) >= hoy && dia(p.fecha_inicio) <= masDias(7)).sort((a, b) => dia(a.fecha_inicio).localeCompare(dia(b.fecha_inicio))),
    recogidas: ps.filter((p) => p.estado === "en_servicio" && dia(p.fecha_fin) <= masDias(7)).sort((a, b) => dia(a.fecha_fin).localeCompare(dia(b.fecha_fin))),
    top: topPor(validos.filter((p) => dia(p.fecha_inicio).slice(0, 4) === anio), nombreCliente, (p) => num(p.total)),
  }
}

export function ResumenPedidos() {
  return (
    <ResumenPlegable cargar={cargar}>
      {(d) => (
        <>
          <KpiGrid>
            <Kpi titulo="Pedidos activos" valor={d.activos.length} nota={eur0(d.importeActivos)} />
            <Kpi titulo="En servicio ahora" valor={d.enServicio.length} />
            <Kpi titulo="Pendientes de pago" valor={d.pendientesPago.length} tono={d.pendientesPago.length ? "aviso" : "ok"} />
            <Kpi titulo="Entregas en 7 días" valor={d.entregas.length} />
            <Kpi titulo="Recogidas en 7 días" valor={d.recogidas.length} tono={d.recogidas.some((p: any) => dia(p.fecha_fin) < hoyISO()) ? "mal" : undefined} />
            <Kpi titulo="Completados este mes" valor={d.completadosMes.length} nota={eur0(d.completadosMes.reduce((s: number, p: any) => s + num(p.total), 0))} />
            <Kpi titulo="Importe del año" valor={eur0(d.totalAnio)} nota="Sin cancelados" />
            <Kpi titulo="Pedidos totales" valor={d.total} />
          </KpiGrid>
          <Dos>
            <Bloque titulo="Entregas próximas" vacio={d.entregas.length ? undefined : "Ninguna en los próximos 7 días."}>
              {d.entregas.slice(0, 8).map((p: any) => (
                <Fila key={p.id} izq={`${fechaES(p.fecha_inicio)} · ${nombreCliente(p)}`} der={p.numero_pedido} />
              ))}
            </Bloque>
            <Bloque titulo="Recogidas próximas o atrasadas" vacio={d.recogidas.length ? undefined : "Ninguna."}>
              {d.recogidas.slice(0, 8).map((p: any) => (
                <Fila key={p.id} izq={`${fechaES(p.fecha_fin)} · ${nombreCliente(p)}`} der={p.numero_pedido} tono={dia(p.fecha_fin) < hoyISO() ? "mal" : undefined} />
              ))}
            </Bloque>
            <Bloque titulo="Clientes con más importe este año" vacio={d.top.length ? undefined : "Sin datos."}>
              {d.top.map((c) => (
                <Fila key={c.nombre} izq={`${c.nombre} (${c.n})`} der={eur0(c.total)} />
              ))}
            </Bloque>
          </Dos>
        </>
      )}
    </ResumenPlegable>
  )
}
