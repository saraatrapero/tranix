"use server"

export async function downloadAlbaranPDF(albaranId: string) {
  const apiUrl = `/api/albaranes/${albaranId}/pdf`
  return { url: apiUrl }
}
