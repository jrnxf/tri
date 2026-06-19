import Delaunator from 'delaunator'

export type Distribution = 'edge' | 'uniform' | 'grid'
export type ColorMode = 'centroid' | 'average'

export interface TriOptions {
  /** Approximate number of interior sample points. */
  pointCount: number
  /** 0..1 — fraction of points placed by edge weighting vs. uniform (edge distribution only). */
  edgeBias: number
  /** 0..1 — minimum normalized edge magnitude a pixel needs to attract points. */
  edgeThreshold: number
  /** >=1 — how sharply point density follows strong edges. */
  edgePower: number
  /** px — blur radius applied before edge detection (denoise). */
  blur: number
  /** px — random positional jitter applied to each point. */
  jitter: number
  distribution: Distribution
  colorMode: ColorMode
  /** integer — deterministic RNG seed. */
  seed: number
}

export const DEFAULT_OPTIONS: TriOptions = {
  pointCount: 1500,
  edgeBias: 0.7,
  edgeThreshold: 0.08,
  edgePower: 4,
  blur: 1,
  jitter: 1.5,
  distribution: 'edge',
  colorMode: 'centroid',
  seed: 1,
}

export interface Triangle {
  ax: number
  ay: number
  bx: number
  by: number
  cx: number
  cy: number
  /** packed CSS color, e.g. "rgb(12,34,56)" */
  color: string
}

export interface TriResult {
  triangles: Triangle[]
  points: [number, number][]
  width: number
  height: number
}

/* ---------------------------------------------------------------- *
 * Deterministic RNG (mulberry32)
 * ---------------------------------------------------------------- */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return function () {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/* ---------------------------------------------------------------- *
 * Image processing
 * ---------------------------------------------------------------- */
function toGrayscale(data: Uint8ClampedArray, n: number): Float32Array {
  const gray = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const o = i * 4
    // Rec. 601 luma
    gray[i] = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]
  }
  return gray
}

/** Separable box blur, `radius` passes approximate a Gaussian. */
function boxBlur(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const r = Math.round(radius)
  if (r <= 0) return src
  const tmp = new Float32Array(src.length)
  const out = new Float32Array(src.length)
  const win = r * 2 + 1

  // horizontal
  for (let y = 0; y < h; y++) {
    const row = y * w
    let sum = 0
    for (let i = -r; i <= r; i++) sum += src[row + Math.min(w - 1, Math.max(0, i))]
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / win
      const add = row + Math.min(w - 1, x + r + 1)
      const sub = row + Math.max(0, x - r)
      sum += src[add] - src[sub]
    }
  }
  // vertical
  for (let x = 0; x < w; x++) {
    let sum = 0
    for (let i = -r; i <= r; i++) sum += tmp[Math.min(h - 1, Math.max(0, i)) * w + x]
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / win
      const add = Math.min(h - 1, y + r + 1) * w + x
      const sub = Math.max(0, y - r) * w + x
      sum += tmp[add] - tmp[sub]
    }
  }
  return out
}

/** Sobel gradient magnitude, normalized to 0..1. */
function sobel(gray: Float32Array, w: number, h: number): Float32Array {
  const mag = new Float32Array(w * h)
  let max = 1e-6
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const tl = gray[i - w - 1]
      const tc = gray[i - w]
      const tr = gray[i - w + 1]
      const ml = gray[i - 1]
      const mr = gray[i + 1]
      const bl = gray[i + w - 1]
      const bc = gray[i + w]
      const br = gray[i + w + 1]
      const gx = -tl - 2 * ml - bl + tr + 2 * mr + br
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br
      const m = Math.sqrt(gx * gx + gy * gy)
      mag[i] = m
      if (m > max) max = m
    }
  }
  const inv = 1 / max
  for (let i = 0; i < mag.length; i++) mag[i] *= inv
  return mag
}

/* ---------------------------------------------------------------- *
 * Point generation
 * ---------------------------------------------------------------- */
function edgeWeightedPoints(
  edge: Float32Array,
  w: number,
  h: number,
  count: number,
  opts: TriOptions,
  rng: () => number,
): [number, number][] {
  // Build a cumulative distribution over pixel weights.
  const weights = new Float64Array(w * h)
  let total = 0
  for (let i = 0; i < edge.length; i++) {
    const e = edge[i]
    const wgt = e >= opts.edgeThreshold ? Math.pow(e, opts.edgePower) : 0
    total += wgt
    weights[i] = total
  }

  const pts: [number, number][] = []
  const edgeCount = Math.round(count * opts.edgeBias)
  const uniformCount = count - edgeCount

  // Edge-driven points via inverse-CDF sampling + binary search.
  if (total > 0) {
    for (let k = 0; k < edgeCount; k++) {
      const target = rng() * total
      let lo = 0
      let hi = weights.length - 1
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (weights[mid] < target) lo = mid + 1
        else hi = mid
      }
      const x = lo % w
      const y = (lo / w) | 0
      pts.push(jit(x, y, w, h, opts.jitter, rng))
    }
  }
  // Remainder uniformly random (keeps flat regions from collapsing).
  const uni = total > 0 ? uniformCount : count
  for (let k = 0; k < uni; k++) {
    pts.push([rng() * w, rng() * h])
  }
  return pts
}

function uniformPoints(w: number, h: number, count: number, rng: () => number): [number, number][] {
  const pts: [number, number][] = []
  for (let k = 0; k < count; k++) pts.push([rng() * w, rng() * h])
  return pts
}

function gridPoints(
  w: number,
  h: number,
  count: number,
  jitter: number,
  rng: () => number,
): [number, number][] {
  const aspect = w / h
  const cols = Math.max(1, Math.round(Math.sqrt(count * aspect)))
  const rows = Math.max(1, Math.round(count / cols))
  const cw = w / cols
  const ch = h / rows
  const pts: [number, number][] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const jx = (rng() - 0.5) * cw * (0.4 + jitter * 0.1)
      const jy = (rng() - 0.5) * ch * (0.4 + jitter * 0.1)
      pts.push([(c + 0.5) * cw + jx, (r + 0.5) * ch + jy])
    }
  }
  return pts
}

function jit(
  x: number,
  y: number,
  w: number,
  h: number,
  amt: number,
  rng: () => number,
): [number, number] {
  if (amt <= 0) return [x, y]
  const nx = x + (rng() - 0.5) * 2 * amt
  const ny = y + (rng() - 0.5) * 2 * amt
  return [Math.min(w - 1, Math.max(0, nx)), Math.min(h - 1, Math.max(0, ny))]
}

/** Boundary points so triangles cover the full frame with no slivers/gaps. */
function boundaryPoints(w: number, h: number, count: number): [number, number][] {
  const per = Math.max(2, Math.round(Math.sqrt(count) / 2))
  const pts: [number, number][] = []
  for (let i = 0; i <= per; i++) {
    const t = i / per
    pts.push([t * (w - 1), 0])
    pts.push([t * (w - 1), h - 1])
    pts.push([0, t * (h - 1)])
    pts.push([w - 1, t * (h - 1)])
  }
  return pts
}

/* ---------------------------------------------------------------- *
 * Color sampling
 * ---------------------------------------------------------------- */
function sampleColor(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  mode: ColorMode,
): string {
  const px = (x: number, y: number, acc: number[]) => {
    const xi = Math.min(w - 1, Math.max(0, Math.round(x)))
    const yi = Math.min(h - 1, Math.max(0, Math.round(y)))
    const o = (yi * w + xi) * 4
    acc[0] += data[o]
    acc[1] += data[o + 1]
    acc[2] += data[o + 2]
    acc[3] += 1
  }

  const gx = (ax + bx + cx) / 3
  const gy = (ay + by + cy) / 3
  const acc = [0, 0, 0, 0]

  if (mode === 'average') {
    // centroid + the three edge midpoints — cheap area approximation
    px(gx, gy, acc)
    px((ax + bx) / 2, (ay + by) / 2, acc)
    px((bx + cx) / 2, (by + cy) / 2, acc)
    px((cx + ax) / 2, (cy + ay) / 2, acc)
  } else {
    px(gx, gy, acc)
  }

  const r = (acc[0] / acc[3]) | 0
  const g = (acc[1] / acc[3]) | 0
  const b = (acc[2] / acc[3]) | 0
  return `rgb(${r},${g},${b})`
}

/* ---------------------------------------------------------------- *
 * Main entry
 * ---------------------------------------------------------------- */
export function triangulate(image: ImageData, opts: TriOptions): TriResult {
  const { width: w, height: h, data } = image
  const rng = mulberry32(opts.seed)

  let points: [number, number][]
  if (opts.distribution === 'uniform') {
    points = uniformPoints(w, h, opts.pointCount, rng)
  } else if (opts.distribution === 'grid') {
    points = gridPoints(w, h, opts.pointCount, opts.jitter, rng)
  } else {
    const gray = toGrayscale(data, w * h)
    const blurred = boxBlur(gray, w, h, opts.blur)
    const edge = sobel(blurred, w, h)
    points = edgeWeightedPoints(edge, w, h, opts.pointCount, opts, rng)
  }

  points = points.concat(boundaryPoints(w, h, opts.pointCount))

  const coords = new Float64Array(points.length * 2)
  for (let i = 0; i < points.length; i++) {
    coords[i * 2] = points[i][0]
    coords[i * 2 + 1] = points[i][1]
  }

  const del = new Delaunator(coords)
  const tri = del.triangles
  const triangles: Triangle[] = []
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i] * 2
    const b = tri[i + 1] * 2
    const c = tri[i + 2] * 2
    const ax = coords[a]
    const ay = coords[a + 1]
    const bx = coords[b]
    const by = coords[b + 1]
    const cx = coords[c]
    const cy = coords[c + 1]
    triangles.push({
      ax,
      ay,
      bx,
      by,
      cx,
      cy,
      color: sampleColor(data, w, h, ax, ay, bx, by, cx, cy, opts.colorMode),
    })
  }

  return { triangles, points, width: w, height: h }
}
