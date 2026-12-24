import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'
import { PDFDocument } from 'pdf-lib'
import { HEIGHT, WIDTH, certificateSvg } from './template.js'

const font = path => fileURLToPath(import.meta.resolve(`@expo-google-fonts/${path}`))
const FONTS = {
  loadSystemFonts: false,
  defaultFontFamily: 'Arimo',
  fontFiles: [
    font('newsreader/400Regular/Newsreader_400Regular.ttf'),
    font('manrope/500Medium/Manrope_500Medium.ttf'),
    font('arimo/400Regular/Arimo_400Regular.ttf'),
    font('arimo/700Bold/Arimo_700Bold.ttf'),
  ],
}

export function measure(text, size) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="100"><text x="5" y="60" font-family="Arimo" font-size="${size}">${text}</text></svg>`
  return new Resvg(svg, { font: FONTS }).getBBox()?.width ?? 0
}

export const svgToPng = (svg, width) => new Resvg(svg, { font: FONTS, fitTo: { mode: 'width', value: width } }).render().asPng()

/** Certificates are drawn from the stored record each time, so a number always yields the same one. */
export function renderPng(certificate, width) {
  return svgToPng(certificateSvg(certificate, measure), width)
}

export async function renderPdf(certificate) {
  const pdf = await PDFDocument.create()
  pdf.setTitle(`TagMi share certificate No. ${certificate.number}`)
  const image = await pdf.embedPng(renderPng(certificate, 2880))
  const size = [842, (842 * HEIGHT) / WIDTH]
  pdf.addPage(size).drawImage(image, { x: 0, y: 0, width: size[0], height: size[1] })
  return Buffer.from(await pdf.save())
}
