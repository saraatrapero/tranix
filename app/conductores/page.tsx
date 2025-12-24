import { redirect } from "next/navigation"

// Redirigir a la sección de conductores en informes
export default function ConductoresPage() {
  redirect("/informes?tab=conductores")
}
