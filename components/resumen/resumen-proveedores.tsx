"use client"

import { getProveedores } from "@/app/actions/proveedores-actions"
import { getFacturasProveedor } from "@/app/actions/facturas-proveedor-actions"
import { ResumenPlegable, KpiGrid, Kpi, Bloque, Fila, Dos, num, dia, eur0, hoyISO, topPor } from "@/components/comunes/resumen-modulo"

async function cargar() {
  const [p, f]: any[] = await Promise.all([getProveedores(), getFacturasProveedor({ limite: 1000 }).catch(() => null)])
  const ps: any[] = p?.data || []
  const fs: any[] = f?.data || []
  const hoy = hoyISO()
  const anio = hoy.slice(0, 4)
  const mes = hoy.slice(0, 7)
  const delAnio = fs.filter((x) => dia(x.fecha_expedicion).slice(0, 4) === anio)
  const clave = (s: any) => String(s || "").trim().toLowerCase()
  const conFactura = new Set<string>()
  for (const x of fs) {
    if (x.proveedor_id) conFactura.add(String(x.proveedor_id))
    if (x.nif_proveedor) conFactura.add(clave(x.nif_proveedor))
  }
  const sinFacturas = ps.filter((x) => !conFactura.has(String(x.id)) && !conFactura.has(clave(x.cif)))
  return {
    total: ps.length,
    activos: ps.filter((x) => x.activo !== false).length,
    nFacturas: delAnio.length,
    gastoAnio: delAnio.reduce((s, x) => s + num(x.total_factura), 0),
    gastoMes: fs.filter((x) => dia(x.fecha_expedicion).slice(0, 7) === mes).reduce((s, x) => s + num(x.total_factura), 0),
    sinCif: ps.filter((x) => !(x.cif || "").trim()).length,
    sinContacto: ps.filter((x) => !(x.email || "").trim() && !(x.telefono || "").trim()).length,
    sinFacturas,
    top: topPor(delAnio, (x) => x.nombre_proveedor, (x) => num(x.total_factura)),
  }
}

export function ResumenProveedores() {
  return (
    <ResumenPlegable cargar={cargar}>
      {(d) => (
        <>
          <KpiGrid>
            <Kpi titulo="Proveedores" valor={d.total} nota={`${d.activos} activos`} />
            <Kpi titulo="Gasto este mes" valor={eur0(d.gastoMes)} />
            <Kpi titulo="Gasto este año" valor={eur0(d.gastoAnio)} nota={`${d.nFacturas} facturas`} />
            <Kpi titulo="Sin facturas" valor={d.sinFacturas.length} nota="Ninguna contabilizada" />
            <Kpi titulo="Sin CIF" valor={d.sinCif} tono={d.sinCif ? "aviso" : "ok"} />
            <Kpi titulo="Sin email ni teléfono" valor={d.sinContacto} tono={d.sinContacto ? "aviso" : "ok"} />
          </KpiGrid>
          <Dos>
            <Bloque titulo="Más gasto este año" vacio={d.top.length ? undefined : "No hay facturas este año."}>
              {d.top.map((c) => (
                <Fila key={c.nombre} izq={`${c.nombre} (${c.n})`} der={eur0(c.total)} />
              ))}
            </Bloque>
            <Bloque titulo="Proveedores sin facturas" vacio={d.sinFacturas.length ? undefined : "Todos tienen facturas."}>
              {d.sinFacturas.slice(0, 8).map((x: any) => (
                <Fila key={x.id} izq={x.nombre} />
              ))}
            </Bloque>
          </Dos>
        </>
      )}
    </ResumenPlegable>
  )
}
