import Delaunator from 'delaunator'
import { Button } from '@/components/ui/button'

const W = 560
const H = 350

// Small deterministic PRNG so the decorative mesh is stable across renders.
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Build a low-poly triangle field with the same triangulator the app uses,
// so the empty state previews what the tool does.
function buildMesh() {
  const rand = mulberry32(11)
  const cols = 6
  const rows = 4
  const pts: [number, number][] = []
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const edge = r === 0 || c === 0 || r === rows || c === cols
      const jx = edge ? 0 : (rand() - 0.5) * (W / cols) * 0.9
      const jy = edge ? 0 : (rand() - 0.5) * (H / rows) * 0.9
      pts.push([(c / cols) * W + jx, (r / rows) * H + jy])
    }
  }
  const del = Delaunator.from(pts)
  const cx = W / 2
  const cy = H / 2
  const maxD = Math.hypot(cx, cy)
  const tris: { d: string; dist: number }[] = []
  for (let i = 0; i < del.triangles.length; i += 3) {
    const a = pts[del.triangles[i]]
    const b = pts[del.triangles[i + 1]]
    const c = pts[del.triangles[i + 2]]
    const mx = (a[0] + b[0] + c[0]) / 3
    const my = (a[1] + b[1] + c[1]) / 3
    tris.push({
      d: `M${a[0]},${a[1]} L${b[0]},${b[1]} L${c[0]},${c[1]} Z`,
      dist: Math.hypot(mx - cx, my - cy) / maxD,
    })
  }
  return tris
}

const MESH = buildMesh()

export function Dropzone({ over, onPick }: { over: boolean; onPick: () => void }) {
  return (
    <div
      role="button"
      tabIndex={0}
      data-over={over}
      onClick={onPick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onPick()
        }
      }}
      className="group relative flex aspect-[16/10] w-[min(560px,92%)] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border bg-background text-center shadow-xl transition-transform duration-300 outline-none hover:scale-[1.01] data-[over=true]:scale-[1.01]"
    >
      {/* Decorative Delaunay mesh, faded toward the edges. */}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
        className="pointer-events-none absolute inset-0 size-full text-primary opacity-60"
      >
        {MESH.map((t, i) => (
          <path
            key={i}
            d={t.d}
            fill="currentColor"
            fillOpacity={0.018 + (1 - t.dist) * 0.05}
            stroke="currentColor"
            strokeOpacity={0.14 - t.dist * 0.09}
            strokeWidth={0.6}
            strokeLinejoin="round"
          />
        ))}
      </svg>

      <div className="relative z-10 flex flex-col items-center gap-4 px-6">
        <div className="flex size-12 items-center justify-center rounded-xl border bg-background/70 text-foreground shadow-sm backdrop-blur-sm">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          >
            <path d="M3 17 9 8l4 5 3-4 5 8z" />
            <circle cx="8" cy="6" r="1.5" />
          </svg>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-base font-medium text-foreground">
            {over ? 'Drop to triangulate' : 'Drop an image to triangulate'}
          </span>
          <span className="text-[13px] text-muted-foreground">
            Turn any photo into low-poly art — runs entirely in your browser.
          </span>
        </div>

        <Button
          size="sm"
          onClick={(e) => {
            e.stopPropagation()
            onPick()
          }}
        >
          Browse files
        </Button>

        <span className="font-mono text-[10.5px] tracking-wider text-muted-foreground/80 uppercase">
          PNG · JPG · WEBP
        </span>
      </div>
    </div>
  )
}
