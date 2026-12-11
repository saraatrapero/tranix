"use client"

import { getArticulos } from "@/app/actions/articulos-actions"
import { ResumenPlegable, KpiGrid, Kpi, Bloque, Fila, Dos, num, eur0 } from "@/components/comunes/resumen-modulo"
import { claveFamilia } from "@/lib/familias"

async function cargar() {
  const r: any = await getArticulos()
  const arts: any[] = r?.data || []
  const total = arts.reduce((s, a) => s + num(a.stock_total), 0)
  const disp = arts.reduce((s, a) => s + num(a.stock_disponible), 0)
  const enUso = Math.max(0, total - disp)
  const fam = new Map<string, { nombre: string; total: number; disp: number; n: number }>()
  for (const a of arts) {
    const nombre = (a.categoria || "Sin familia").toString().trim() || "Sin familia"
    const k = claveFamilia(nombre)
    const g = fam.get(k) ?? { nombre, total: 0, disp: 0, n: 0 }
    g.total += num(a.stock_total)
    g.disp += num(a.stock_disponible)
    g.n++
    fam.set(k, g)
  }
  return {
    n: arts.length,
    inactivos: arts.filter((a) => a.activo === false).length,
    total, disp, enUso,
    ocupacion: total > 0 ? (enUso / total) * 100 : 0,
    valorDia: arts.reduce((s, a) => s + num(a.precio_dia) * num(a.stock_total), 0),
    sinStock: arts.filter((a) => a.activo !== false && num(a.stock_total) > 0 && num(a.stock_disponible) <= 0),
    sinPrecio: arts.filter((a) => a.activo !== false && num(a.precio_dia) <= 0).length,
    familias: [...fam.values()].sort((a, b) => b.total - a.total),
  }
}

export function ResumenArticulos() {
  return (
    <ResumenPlegable cargar={cargar}>
      {(d) => (
        <>
          <KpiGrid>
            <Kpi titulo="Artículos" valor={d.n} nota={d.inactivos ? `${d.inactivos} inactivos` : undefined} />
            <Kpi titulo="Unidades totales" valor={d.total} nota={`${d.disp} disponibles`} />
            <Kpi titulo="En uso ahora" valor={d.enUso} nota={`${d.ocupacion.toFixed(0)}% ocupación`} tono={d.ocupacion > 85 ? "aviso" : undefined} />
            <Kpi titulo="Capacidad / día" valor={eur0(d.valorDia)} nota="Precio día × unidades" />
            <Kpi titulo="Sin stock disponible" valor={d.sinStock.length} tono={d.sinStock.length ? "aviso" : "ok"} />
            <Kpi titulo="Sin precio por día" valor={d.sinPrecio} tono={d.sinPrecio ? "mal" : "ok"} />
            <Kpi titulo="Familias" valor={d.familias.length} />
          </KpiGrid>
          <Dos>
            <Bloque titulo="Familias (unidades · ocupación)">
              {d.familias.slice(0, 8).map((f) => (
                <Fila key={f.nombre} izq={`${f.nombre} (${f.n})`} der={`${f.total} · ${f.total ? Math.round(((f.total - f.disp) / f.total) * 100) : 0}%`} />
              ))}
            </Bloque>
            <Bloque titulo="Sin stock disponible" vacio={d.sinStock.length ? undefined : "Todo tiene stock."}>
              {d.sinStock.slice(0, 8).map((a: any) => (
                <Fila key={a.id} izq={a.nombre} der={`0/${a.stock_total}`} tono="mal" />
              ))}
            </Bloque>
          </Dos>
        </>
      )}
    </ResumenPlegable>
  )
}
