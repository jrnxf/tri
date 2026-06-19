import type { TriResult } from './triangulate'

export interface RenderStyle {
  /** show triangle outlines */
  wireframe: boolean
  /** if true, only draw outlines (no fills) */
  wireframeOnly: boolean
  strokeColor: string
  strokeWidth: number
  strokeOpacity: number
  /** background painted behind triangles */
  background: string
  /** show the generated sample points */
  showPoints: boolean
}

export const DEFAULT_STYLE: RenderStyle = {
  wireframe: false,
  wireframeOnly: false,
  strokeColor: '#000000',
  strokeWidth: 0.5,
  strokeOpacity: 0.25,
  background: '#ffffff',
  showPoints: false,
}

export function renderToCanvas(
  canvas: HTMLCanvasElement,
  result: TriResult,
  style: RenderStyle,
  scale = 1,
): void {
  canvas.width = Math.round(result.width * scale)
  canvas.height = Math.round(result.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(scale, 0, 0, scale, 0, 0)

  ctx.fillStyle = style.background
  ctx.fillRect(0, 0, result.width, result.height)

  // Slight overlap kills hairline seams between fills.
  ctx.lineJoin = 'round'

  for (const t of result.triangles) {
    ctx.beginPath()
    ctx.moveTo(t.ax, t.ay)
    ctx.lineTo(t.bx, t.by)
    ctx.lineTo(t.cx, t.cy)
    ctx.closePath()
    if (!style.wireframeOnly) {
      ctx.fillStyle = t.color
      ctx.fill()
      // 1px self-stroke in the fill color seals anti-aliased gaps
      ctx.strokeStyle = t.color
      ctx.lineWidth = 1 / scale
      ctx.stroke()
    }
  }

  if (style.wireframe || style.wireframeOnly) {
    ctx.globalAlpha = style.strokeOpacity
    ctx.strokeStyle = style.strokeColor
    ctx.lineWidth = style.strokeWidth / scale
    for (const t of result.triangles) {
      ctx.beginPath()
      ctx.moveTo(t.ax, t.ay)
      ctx.lineTo(t.bx, t.by)
      ctx.lineTo(t.cx, t.cy)
      ctx.closePath()
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }

  if (style.showPoints) {
    ctx.fillStyle = '#ff2d55'
    const r = 1.5 / scale
    for (const [x, y] of result.points) {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

export function buildSVG(result: TriResult, style: RenderStyle): string {
  const { width, height, triangles } = result
  const f = (n: number) => Math.round(n * 100) / 100
  const parts: string[] = []
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
  )
  parts.push(`<rect width="${width}" height="${height}" fill="${style.background}"/>`)

  const strokeAttr =
    style.wireframe || style.wireframeOnly
      ? ` stroke="${style.strokeColor}" stroke-width="${style.strokeWidth}" stroke-opacity="${style.strokeOpacity}"`
      : ''

  for (const t of triangles) {
    const d = `M${f(t.ax)},${f(t.ay)} ${f(t.bx)},${f(t.by)} ${f(t.cx)},${f(t.cy)}Z`
    const fill = style.wireframeOnly ? 'none' : t.color
    // shape-rendering crispEdges avoids seams in SVG viewers
    parts.push(`<path d="${d}" fill="${fill}"${strokeAttr} shape-rendering="crispEdges"/>`)
  }
  parts.push('</svg>')
  return parts.join('')
}
