import type { Category, DietaryCard } from './types'

const width = 400
const maxScale = 3
const edge = 12
const inset = 34
const teal = '#076b5c'
const red = '#a82d2a'
const ink = '#153c34'
const muted = '#53665e'

// Only serialize the local Lucide shape. Neither the page nor the user's text
// is passed through SVG/HTML or sent to a rendering service.
async function headingIcon(category: Category, color: string) {
  const icon = document.querySelector<SVGSVGElement>('svg[data-card-icon="' + category + '"]')
  if (!icon) return
  const svg = icon.cloneNode(true) as SVGSVGElement
  svg.setAttribute('stroke', color)
  svg.setAttribute('width', String(21 * maxScale))
  svg.setAttribute('height', String(21 * maxScale))
  const image = new Image()
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
  await image.decode()
  return image
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = []
  const fits = (s: string) => ctx.measureText(s).width <= maxWidth
  for (const paragraph of text.split(/\r\n?|\n/)) {
    // Keep Latin words intact and Chinese punctuation with its preceding character.
    const tokens = paragraph.match(/\s+|(?:\p{Script=Han}|[^\s\p{Script=Han}]+)[，。！？、；：）》」】”]*/gu) ?? []
    let line = ''
    for (const token of tokens) {
      if (line && !fits(line + token)) {
        lines.push(line.trimEnd())
        line = ''
      }
      if (!line && !token.trim()) continue
      if (fits(token)) {
        line += token
        continue
      }
      // A custom value may be wider than the card even without spaces.
      const pieces = Intl.Segmenter
        ? Array.from(new Intl.Segmenter().segment(token), s => s.segment)
        : Array.from(token)
      for (const segment of pieces) {
        if (line && !fits(line + segment)) {
          lines.push(line)
          line = ''
        }
        line += segment
      }
    }
    lines.push(line.trimEnd())
  }
  return lines
}

export async function exportCard(card: DietaryCard): Promise<Blob> {
  await document.fonts.ready
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  const panel = (x: number, y: number, height: number, radius: number) => {
    ctx.beginPath()
    if (ctx.roundRect) ctx.roundRect(x, y, width - 2 * x, height, radius)
    else ctx.rect(x, y, width - 2 * x, height)
  }

  // Queue the measured rows first. The canvas height follows the last line,
  // independent of the phone viewport or the staff-mode scroll position.
  const backgrounds: (() => void)[] = []
  const foreground: (() => void)[] = []
  let y = edge + 5
  const add = (text: string, size: number, weight: number, color: string, x = inset) => {
    const font = weight + ' ' + size + 'px "DM Sans Variable", "PingFang SC", "Microsoft YaHei", sans-serif'
    const step = Math.ceil(size * 1.4)
    ctx.font = font
    for (const line of wrap(ctx, text, width - inset - x)) {
      const baseline = y + step / 2
      foreground.push(() => {
        ctx.font = font
        ctx.fillStyle = color
        ctx.fillText(line, x, baseline)
      })
      y += step
    }
  }

  let divider = false
  for (const { category, title, lines } of card.sections) {
    const alert = category === 'allergies' || category === 'conflicts'
    const accent = alert ? red : category === 'questions' ? '#8b470f' : teal
    const top = y
    y += 18
    if (title) {
      const icon = await headingIcon(category, accent)
      if (icon) foreground.push(() => ctx.drawImage(icon, inset, top + 20, 21, 21))
      const x = icon ? inset + 29 : inset
      add(title.textZh, 18, 750, accent, x)
      add(title.textEn, 13, 650, accent, x)
      y += 9
    }
    lines.forEach(({ textZh, textEn, emphasis }, i) => {
      if (i) y += 11
      const strong = emphasis || category === 'closing'
      add(textZh, emphasis ? 21 : 18, emphasis ? 750 : 620, strong ? accent : ink)
      y += 2
      add(textEn, emphasis ? 16 : 14, emphasis ? 650 : 450, strong ? accent : muted)
    })
    y += 18
    const height = y - top
    if (alert) backgrounds.push(() => {
      ctx.fillStyle = '#fff2ef'
      panel(edge + 10, top + 2, height - 4, 13)
      ctx.fill()
    })
    else if (divider) backgrounds.push(() => {
      ctx.fillStyle = '#dce5de'
      ctx.fillRect(inset, top, width - inset * 2, 1)
    })
    divider = !alert
  }

  const height = y + edge
  // Bilingual custom notes can make a card much taller than one screen.
  // Reduce only the export resolution before hitting mobile canvas limits.
  const scale = Math.min(maxScale, 16384 / height, Math.sqrt(16000000 / (width * height)))
  canvas.width = Math.ceil(width * scale)
  canvas.height = Math.ceil(height * scale)
  ctx.scale(scale, scale)
  ctx.fillStyle = '#f4f7f4'
  ctx.fillRect(0, 0, width, height)
  panel(edge, edge, height - 2 * edge, 20)
  ctx.clip()
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = teal
  ctx.fillRect(edge, edge, width - edge * 2, 5)
  ctx.textBaseline = 'middle'
  backgrounds.forEach(draw => draw())
  foreground.forEach(draw => draw())

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      canvas.height = 0
      if (blob) resolve(blob)
      else reject(new Error('Could not encode the complete card'))
    }, 'image/png')
  })
}
