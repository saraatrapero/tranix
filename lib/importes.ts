/**
 * Importes de las líneas de reservas y pedidos. Es el único sitio donde se decide por cuánto se multiplica
 * cada precio: lo usan la pantalla, lo que se guarda y los PDF, para que siempre coincidan.
 */

const DIA = 1000 * 60 * 60 * 24

/** A céntimos. `toPrecision` quita el error de coma flotante (3 × 1,005 = 3,0149999…). */
export const redondear = (n: number) => Math.round(Number((n * 100).toPrecision(12))) / 100

/** Días de alquiler entre dos fechas; recoger el mismo día cuenta como uno. */
export function diasAlquiler(inicio?: string | Date | null, fin?: string | Date | null): number {
  if (!inicio || !fin) return 1
  const dias = Math.ceil((new Date(fin).getTime() - new Date(inicio).getTime()) / DIA)
  return Number.isFinite(dias) ? Math.max(1, dias) : 1
}

/** Fines de semana que toca el período (los parciales cuentan enteros). */
function finesDeSemana(inicio: string | Date, fin: string | Date): number {
  let n = 0
  const ultimo = new Date(fin)
  for (const d = new Date(inicio); d <= ultimo; d.setDate(d.getDate() + 1)) if (d.getDay() === 0 || d.getDay() === 6) n++
  return Math.max(1, Math.ceil(n / 2))
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** Por cuánto se multiplica cantidad × precio según el tipo de facturación, y cómo se explica. */
export function periodo(
  tipo: string | null | undefined,
  inicio?: string | Date | null,
  fin?: string | Date | null,
): { veces: number; texto: string } {
  const dias = diasAlquiler(inicio, fin)
  switch (tipo || "dia") {
    case "dia":
    case "diaCalendario":
      return { veces: dias, texto: plural(dias, "día", "días") }
    case "noche":
      return { veces: dias, texto: plural(dias, "noche", "noches") }
    case "hora":
      return { veces: dias * 24, texto: `${dias * 24} horas` }
    case "finSemana": {
      const n = inicio && fin ? finesDeSemana(inicio, fin) : 1
      return { veces: n, texto: `${n} f. sem.` }
    }
    case "mes": {
      const n = Math.max(1, Math.ceil(dias / 30))
      return { veces: n, texto: plural(n, "mes", "meses") }
    }
    case "evento":
      return { veces: 1, texto: "evento" }
    case "metro":
      return { veces: 1, texto: "metros" }
    default:
      return { veces: 1, texto: "-" }
  }
}

/** Importe sin IVA de una línea, redondeado a céntimos para que la suma cuadre con lo que se ve. */
export function importeLinea(
  linea: { cantidad?: unknown; precio_unitario?: unknown; tipo_facturacion?: string | null },
  inicio?: string | Date | null,
  fin?: string | Date | null,
): number {
  return redondear((Number(linea.cantidad) || 0) * (Number(linea.precio_unitario) || 0) * periodo(linea.tipo_facturacion, inicio, fin).veces)
}

/** Importe guardado de un extra; si no lo tiene, cantidad × precio (× días si es por día). */
export function importeExtra(
  extra: { cantidad?: unknown; precio_unitario?: unknown; precio_base?: unknown; subtotal?: unknown; tipo_calculo?: string | null },
  dias: number,
): number {
  if (extra.subtotal !== null && extra.subtotal !== undefined) return redondear(Number(extra.subtotal) || 0)
  const base = (Number(extra.cantidad) || 1) * (Number(extra.precio_unitario ?? extra.precio_base) || 0)
  return redondear(extra.tipo_calculo === "por_dia" ? base * dias : base)
}
