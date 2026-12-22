import { pixelsPerMetre } from './wellLayout'

export function printWellPages(stage, diagram, name, { fitToPage = false } = {}) {
  const printout = document.createElement('div')
  printout.className = 'well-printout'
  const style = document.createElement('style')
  style.textContent = `
    .well-printout { display: none; }
    @page { size: A4 landscape; margin: 10mm; }
    @media print {
      html, body { position: static !important; height: auto !important; overflow: visible !important; margin: 0 !important; }
      body > :not(.well-printout) { display: none !important; }
      .well-printout { display: block; color: black; background: white; }
      .well-printout section + section { break-before: page; }
      .well-printout header { height: 9mm; font: bold 12pt Arial, sans-serif; }
      .well-printout canvas { display: block; max-width: 100%; }
    }`

  const headerHeight = Math.ceil(diagram.bodyTop) + 1
  // A4 landscape has 190 mm below the margins. Reserve room for the title and rounding.
  const pageHeight = Math.floor(0.18 * pixelsPerMetre)
  const width = stage.width()
  const printScale = fitToPage
    ? Math.min(1, pageHeight / stage.height(), (0.277 * pixelsPerMetre) / width)
    : 1
  const denominator = diagram.denominator && diagram.denominator / printScale
  const scale = denominator?.toLocaleString('ru-RU', { maximumFractionDigits: 2 })
  const sliceHeight = Math.max(1, pageHeight - headerHeight)
  function copyStrip(page, y, height) {
    const canvas = stage.toCanvas({ x: 0, y, width, height, pixelRatio: 2 })
    // Konva positions its canvases absolutely. Printed strips belong in page flow.
    canvas.style.position = 'static'
    canvas.style.width = `${width * printScale}px`
    canvas.style.height = `${height * printScale}px`
    page.append(canvas)
  }
  for (let y = headerHeight; y < stage.height();) {
    const page = document.createElement('section')
    const title = document.createElement('header')
    title.textContent = ['Схема скважины', name, scale && `· Вертикальный масштаб 1:${scale}`]
      .filter(Boolean)
      .join(' ')
    page.append(title)
    copyStrip(page, 0, headerHeight)
    let end = fitToPage ? stage.height() : Math.min(y + sliceHeight, stage.height())
    // Keep an ordinary callout on one sheet. Very long notes can span several sheets.
    let cut = end
    while (cut < stage.height() && cut > y) {
      const crossing = diagram.labels.find(
        (label) => label.y + 1 < cut && label.y + 1 + label.height > cut,
      )
      if (!crossing) break
      cut = Math.floor(crossing.y + 1)
    }
    if (cut > y) end = cut
    copyStrip(page, y, end - y)
    printout.append(page)
    y = end
  }
  document.head.append(style)
  document.body.append(printout)
  const cleanup = () => {
    printout.remove()
    style.remove()
  }
  window.addEventListener('afterprint', cleanup, { once: true })
  try {
    window.print()
  } catch (error) {
    window.removeEventListener('afterprint', cleanup)
    cleanup()
    throw error
  }
}
