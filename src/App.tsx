import { useCallback, useEffect, useRef, useState } from 'react'
import { triangulate, DEFAULT_OPTIONS, type TriOptions, type TriResult } from './triangulate'
import { renderToCanvas, buildSVG, DEFAULT_STYLE, type RenderStyle } from './render'
import { ColorField, Group, Segmented, Slider, Toggle } from './components/controls'
import { Dropzone } from './components/dropzone'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ChevronDownIcon } from 'lucide-react'

// Cap the working buffer so huge uploads stay responsive.
const MAX_DIM = 1400

function loadImageData(file: File): Promise<{ data: ImageData; name: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height))
      const w = Math.max(1, Math.round(img.width * scale))
      const h = Math.max(1, Math.round(img.height * scale))
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(img, 0, 0, w, h)
      URL.revokeObjectURL(url)
      resolve({ data: ctx.getImageData(0, 0, w, h), name: file.name.replace(/\.[^.]+$/, '') })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not load image'))
    }
    img.src = url
  })
}

export default function App() {
  const [opts, setOpts] = useState<TriOptions>(DEFAULT_OPTIONS)
  const [style, setStyle] = useState<RenderStyle>(DEFAULT_STYLE)
  const [imageData, setImageData] = useState<ImageData | null>(null)
  const [name, setName] = useState('triangulated')
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const [triCount, setTriCount] = useState(0)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const resultRef = useRef<TriResult | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const rafRef = useRef<number>(0)

  const setOpt = <K extends keyof TriOptions>(k: K, v: TriOptions[K]) =>
    setOpts((o) => ({ ...o, [k]: v }))
  const setSty = <K extends keyof RenderStyle>(k: K, v: RenderStyle[K]) =>
    setStyle((s) => ({ ...s, [k]: v }))

  const ingest = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) return
    setBusy(true)
    try {
      const { data, name } = await loadImageData(file)
      setImageData(data)
      setName(name || 'triangulated')
    } finally {
      setBusy(false)
    }
  }, [])

  // Recompute whenever the image or any knob changes (debounced to a frame).
  useEffect(() => {
    if (!imageData || !canvasRef.current) return
    setBusy(true)
    cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => {
      const result = triangulate(imageData, opts)
      resultRef.current = result
      renderToCanvas(canvasRef.current!, result, style)
      setTriCount(result.triangles.length)
      setBusy(false)
    })
    return () => cancelAnimationFrame(rafRef.current)
  }, [imageData, opts, style])

  const onPick = () => fileRef.current?.click()

  const downloadPNG = () => {
    if (!resultRef.current) return
    const c = document.createElement('canvas')
    renderToCanvas(c, resultRef.current, style, 2) // 2x for crisp export
    c.toBlob((blob) => {
      if (blob) saveBlob(blob, `${name}-tri.png`)
    }, 'image/png')
  }

  const downloadSVG = () => {
    if (!resultRef.current) return
    const svg = buildSVG(resultRef.current, style)
    saveBlob(new Blob([svg], { type: 'image/svg+xml' }), `${name}-tri.svg`)
  }

  return (
    <div
      className="flex h-full flex-col bg-background text-foreground"
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const f = e.dataTransfer.files[0]
        if (f) ingest(f)
      }}
    >
      <header className="flex items-center justify-between border-b px-5 py-3">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-[15px] font-semibold tracking-tight">Tri</h1>
          <span className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
            Delaunay Triangulator
          </span>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={onPick}>
            {imageData ? 'Replace' : 'Open'}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" disabled={!imageData}>
                Export
                <ChevronDownIcon data-icon="inline-end" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuItem onSelect={downloadPNG}>PNG</DropdownMenuItem>
                <DropdownMenuItem onSelect={downloadSVG}>SVG</DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-80 min-h-0 shrink-0 flex-col border-r bg-background">
          <ScrollArea className="min-h-0 flex-1">
            <div className="flex flex-col divide-y">
              <Group title="Points">
                <Segmented
                  label="Distribution"
                  value={opts.distribution}
                  onChange={(v) => setOpt('distribution', v)}
                  options={[
                    { value: 'edge', label: 'Edge' },
                    { value: 'uniform', label: 'Random' },
                    { value: 'grid', label: 'Grid' },
                  ]}
                />
                <Slider
                  label="Point count"
                  value={opts.pointCount}
                  min={50}
                  max={8000}
                  step={50}
                  onChange={(v) => setOpt('pointCount', v)}
                />
                <Slider
                  label="Jitter"
                  value={opts.jitter}
                  min={0}
                  max={12}
                  step={0.5}
                  format={(v) => `${v}px`}
                  onChange={(v) => setOpt('jitter', v)}
                />
              </Group>

              {opts.distribution === 'edge' && (
                <Group title="Edge detection">
                  <Slider
                    label="Edge bias"
                    value={opts.edgeBias}
                    min={0}
                    max={1}
                    step={0.05}
                    format={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => setOpt('edgeBias', v)}
                  />
                  <Slider
                    label="Threshold"
                    value={opts.edgeThreshold}
                    min={0}
                    max={0.5}
                    step={0.01}
                    format={(v) => v.toFixed(2)}
                    onChange={(v) => setOpt('edgeThreshold', v)}
                  />
                  <Slider
                    label="Edge sharpness"
                    value={opts.edgePower}
                    min={1}
                    max={8}
                    step={0.5}
                    onChange={(v) => setOpt('edgePower', v)}
                  />
                  <Slider
                    label="Denoise blur"
                    value={opts.blur}
                    min={0}
                    max={6}
                    step={1}
                    format={(v) => `${v}px`}
                    onChange={(v) => setOpt('blur', v)}
                  />
                </Group>
              )}

              <Group title="Color">
                <Segmented
                  label="Sampling"
                  value={opts.colorMode}
                  onChange={(v) => setOpt('colorMode', v)}
                  options={[
                    { value: 'centroid', label: 'Centroid' },
                    { value: 'average', label: 'Average' },
                  ]}
                />
                <ColorField
                  label="Background"
                  value={style.background}
                  onChange={(v) => setSty('background', v)}
                />
              </Group>

              <Group title="Wireframe">
                <Toggle
                  label="Show edges"
                  checked={style.wireframe}
                  onChange={(v) => setSty('wireframe', v)}
                />
                <Toggle
                  label="Edges only (no fill)"
                  checked={style.wireframeOnly}
                  onChange={(v) => setSty('wireframeOnly', v)}
                />
                {(style.wireframe || style.wireframeOnly) && (
                  <>
                    <ColorField
                      label="Edge color"
                      value={style.strokeColor}
                      onChange={(v) => setSty('strokeColor', v)}
                    />
                    <Slider
                      label="Edge width"
                      value={style.strokeWidth}
                      min={0.25}
                      max={4}
                      step={0.25}
                      format={(v) => `${v}px`}
                      onChange={(v) => setSty('strokeWidth', v)}
                    />
                    <Slider
                      label="Edge opacity"
                      value={style.strokeOpacity}
                      min={0}
                      max={1}
                      step={0.05}
                      format={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => setSty('strokeOpacity', v)}
                    />
                  </>
                )}
                <Toggle
                  label="Show sample points"
                  checked={style.showPoints}
                  onChange={(v) => setSty('showPoints', v)}
                />
              </Group>

              <Group title="Seed">
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                    onClick={() => setOpt('seed', Math.floor(Math.random() * 1e9))}
                  >
                    Randomize ↻
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setOpts(DEFAULT_OPTIONS)
                      setStyle(DEFAULT_STYLE)
                    }}
                  >
                    Reset
                  </Button>
                </div>
                {imageData && (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {triCount.toLocaleString()} triangles · {imageData.width}×{imageData.height}px
                    buffer
                  </p>
                )}
              </Group>
            </div>
          </ScrollArea>
        </aside>

        <div
          className="relative flex flex-1 items-center justify-center overflow-auto p-7"
          style={{
            backgroundImage:
              'linear-gradient(45deg, var(--checker) 25%, transparent 25%), linear-gradient(-45deg, var(--checker) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--checker) 75%), linear-gradient(-45deg, transparent 75%, var(--checker) 75%)',
            backgroundSize: '20px 20px',
            backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0',
          }}
        >
          {busy && imageData && (
            <Badge variant="secondary" className="absolute top-4 left-1/2 -translate-x-1/2 font-mono">
              Triangulating…
            </Badge>
          )}
          {imageData ? (
            <canvas ref={canvasRef} className="max-h-full max-w-full rounded-sm shadow-2xl" />
          ) : (
            <Dropzone over={over} onPick={onPick} />
          )}
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) ingest(f)
          e.target.value = ''
        }}
      />
    </div>
  )
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
