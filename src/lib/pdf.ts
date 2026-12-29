/** Renders a DOM element to a PDF. Libraries are loaded on demand to keep the first page light. */
export async function elementToPdf(el: HTMLElement, filename: string, size: 'a4' | { w: number; h: number } = 'a4') {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')])
  const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false })
  const img = canvas.toDataURL('image/jpeg', 0.95)
  if (size === 'a4') {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
    const w = 210, pageH = 297
    const h = (canvas.height * w) / canvas.width
    let y = 0
    pdf.addImage(img, 'JPEG', 0, y, w, h)
    while (h + y > pageH + 0.5) { y -= pageH; pdf.addPage(); pdf.addImage(img, 'JPEG', 0, y, w, h) }
    pdf.save(filename)
  } else {
    const pdf = new jsPDF({ unit: 'mm', format: [size.w, size.h], orientation: size.w > size.h ? 'l' : 'p' })
    pdf.addImage(img, 'JPEG', 0, 0, size.w, size.h)
    pdf.save(filename)
  }
}

export async function downloadXlsx(filename: string, sheets: Record<string, (string | number | null)[][]>) {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  for (const [name, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name.slice(0, 31))
  XLSX.writeFile(wb, filename)
}
