import { FACES } from './font'

export type Meter = {
  label: string
  short: string
  percent?: number
  note: string
}

export type Detail = 'text' | 'bar' | 'full'

const SIZE = 12
const HEIGHT = 20
const BASELINE = 14.5
const BAR_WIDTH = 56
const GAP = 6
const SPACE = 18
const FAMILY = "UsageMeterSans,'Pretendard Variable',Pretendard,sans-serif"
const TONES = { success: '#3fa66a', warning: '#d0892e', error: '#d9534f' }

const STYLE = Object.entries(FACES)
  .map(
    ([weight, face]) =>
      `@font-face{font-family:UsageMeterSans;font-weight:${weight};src:url(data:font/woff2;base64,${face.data}) format('woff2')}`,
  )
  .join('')

export const percentText = (percent: number | undefined) =>
  percent === undefined ? '–' : `${Math.round(percent)}%`

export const tone = (percent: number) => {
  if (percent >= 90) return 'error'
  if (percent >= 70) return 'warning'

  return 'success'
}

const measure = (text: string, weight: keyof typeof FACES) => {
  const advances: Record<string, number> = FACES[weight].advances

  return Array.from(text).reduce(
    (sum, char) => sum + (advances[char] ?? 1) * SIZE,
    0,
  )
}

export const card = (list: Meter[], detail: Detail) => {
  const parts: string[] = []
  let x = 0

  const write = (
    text: string,
    weight: keyof typeof FACES,
    fill: string,
  ) => {
    const width = Math.ceil(measure(text, weight))

    parts.push(
      `<text x="${x}" y="${BASELINE}" font-weight="${weight}" fill="${fill}">${text}</text>`,
    )
    x += width
  }

  const bar = (width: number, fill: string, opacity: number) =>
    parts.push(
      `<rect x="${x}" y="7.5" width="${width}" height="5" rx="2.5" fill="${fill}" fill-opacity="${opacity}"/>`,
    )

  list.forEach((meter, index) => {
    const filled = Math.max(0, Math.min(100, Math.round(meter.percent ?? 0)))
    const color =
      meter.percent === undefined ? '#8b8b8b' : TONES[tone(filled)]

    if (index > 0) x += SPACE

    write(detail === 'text' ? meter.short : meter.label, '400', '#8b8b8b')
    x += GAP

    if (detail !== 'text') {
      bar(BAR_WIDTH, '#8b8b8b', 0.3)
      if (filled > 0) bar(Math.max(5, (BAR_WIDTH * filled) / 100), color, 1)
      x += BAR_WIDTH + GAP
    }

    write(percentText(meter.percent), '600', color)

    if (detail === 'full' && meter.note !== '') {
      x += GAP
      write(meter.note, '400', '#8b8b8b')
    }
  })

  const width = Math.ceil(x)
  const source = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEIGHT}" viewBox="0 0 ${width} ${HEIGHT}" font-family="${FAMILY}" font-size="${SIZE}"><style>${STYLE}</style>${parts.join('')}</svg>`
  const alt = list
    .map(meter => `${meter.label} ${percentText(meter.percent)}`)
    .join(', ')

  return { source, alt, width, height: HEIGHT }
}
