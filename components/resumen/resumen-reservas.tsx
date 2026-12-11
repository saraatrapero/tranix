"use client"

import { getReservas } from "@/app/actions/reservas-actions"
import { ResumenPlegable, KpiGrid, Kpi, Bloque, Fila, Dos, num, dia, eur0, fechaES, hoyISO, masDias, topPor } from "@/components/comunes/resumen-modulo"

async function cargar() {
  const r: any = await getReservas()
  const rs: any[] = r?.data || []
  const hoy = hoyISO()
  const vivas = rs.filter((x) => x.estado === "provisional" || x.estado === "confirmado")
  const prov = rs.filter((x) => x.estado === "provisional")
  const conf = rs.filter((x) => x.estado === "confirmado")
  const suma = (l: any[]) => l.reduce((s, x) => s + num(x.total), 0)
  const mes = hoy.slice(0, 7)
  return {
    total: rs.length,
    prov, conf,
    importeProv: suma(prov), importeConf: suma(conf),
    convertidas: rs.filter((x) => x.estado === "convertida_a_pedido").length,
    expiradas: rs.filter((x) => x.estado === "expirada").length,
    canceladas: rs.filter((x) => x.estado === "cancelada").length,
    delMes: rs.filter((x) => dia(x.fecha_reserva || x.created_at).slice(0, 7) === mes).length,
    porExpirar: prov.filter((x) => dia(x.fecha_expiracion) && dia(x.fecha_expiracion) <= masDias(3)).sort((a, b) => dia(a.fecha_expiracion).localeCompare(dia(b.fecha_expiracion))),
    proximas: vivas.filter((x) => dia(x.fecha_inicio) >= hoy && dia(x.fecha_inicio) <= masDias(7)).sort((a, b) => dia(a.fecha_inicio).localeCompare(dia(b.fecha_inicio))),
    top: topPor(vivas, (x) => x.cliente_nombre, (x) => num(x.total)),
  }
}

export function ResumenReservas() {
  return (
    <ResumenPlegable cargar={cargar}>
      {(d) => {
        const cerradas = d.convertidas + d.expiradas + d.canceladas
        return (
          <>
            <KpiGrid>
              <Kpi titulo="Provisionales" valor={d.prov.length} nota={eur0(d.importeProv)} tono={d.prov.length ? "aviso" : undefined} />
              <Kpi titulo="Confirmadas" valor={d.conf.length} nota={eur0(d.importeConf)} />
              <Kpi titulo="Por expirar (3 días)" valor={d.porExpirar.length} tono={d.porExpirar.length ? "mal" : "ok"} />
              <Kpi titulo="Empiezan en 7 días" valor={d.proximas.length} />
              <Kpi titulo="Nuevas este mes" valor={d.delMes} />
              <Kpi titulo="Convertidas a pedido" valor={d.convertidas} nota={cerradas ? `${Math.round((d.convertidas / cerradas) * 100)}% de las cerradas` : undefined} />
              <Kpi titulo="Expiradas" valor={d.expiradas} tono={d.expiradas ? "aviso" : undefined} />
              <Kpi titulo="Canceladas" valor={d.canceladas} />
            </KpiGrid>
            <Dos>
              <Bloque titulo="Provisionales a punto de expirar" vacio={d.porExpirar.length ? undefined : "Ninguna."}>
                {d.porExpirar.slice(0, 8).map((x: any) => (
                  <Fila key={x.id} izq={`${x.numero_reserva} · ${x.cliente_nombre || "Sin cliente"}`} der={fechaES(x.fecha_expiracion)} tono="mal" />
                ))}
              </Bloque>
              <Bloque titulo="Empiezan en los próximos 7 días" vacio={d.proximas.length ? undefined : "Ninguna."}>
                {d.proximas.slice(0, 8).map((x: any) => (
                  <Fila key={x.id} izq={`${fechaES(x.fecha_inicio)} · ${x.cliente_nombre || "Sin cliente"}`} der={eur0(num(x.total))} />
                ))}
              </Bloque>
              <Bloque titulo="Clientes con más importe en reservas vivas" vacio={d.top.length ? undefined : "Sin datos."}>
                {d.top.map((c) => (
                  <Fila key={c.nombre} izq={`${c.nombre} (${c.n})`} der={eur0(c.total)} />
                ))}
              </Bloque>
            </Dos>
          </>
        )
      }}
    </ResumenPlegable>
  )
}
