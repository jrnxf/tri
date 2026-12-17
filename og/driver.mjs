// Needs the playwright package and its Chromium (bunx playwright install chromium).
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PAGE = 'file://' + join(__dirname, 'generate.html')
const OUT = join(__dirname, '..', 'public')

// shared vivid gradient-mesh palette (indigo → violet → magenta → amber on near-black)
const palette = {
  base0: '#180e2e',
  base1: '#08080c',
  blobs: [
    { x: 0.80, y: 0.32, r: 0.55, color: 'rgba(255,45,85,0.90)' }, // brand pink/red
    { x: 0.58, y: 0.74, r: 0.52, color: 'rgba(139,92,246,0.85)' }, // violet
    { x: 0.95, y: 0.82, r: 0.42, color: 'rgba(255,159,67,0.72)' }, // amber
    { x: 0.46, y: 0.12, r: 0.40, color: 'rgba(56,189,248,0.55)' }, // cyan
  ],
}

const wireframe = { color: 'rgba(255,255,255,1)', width: 1.6, opacity: 0.10 }

// card definitions: name, css dimensions, sample-point count, layout
const cards = [
  {
    name: 'og.png',
    w: 1200, h: 630, count: 520,
    layout: ({ pad }) => `
      .content { left: ${pad}px; bottom: ${pad}px; }
      .mark { --gap: 18px; font-size: 110px; margin-bottom: 22px; }
      .tag { font-size: 27px; max-width: 660px; }
      .chip { margin-top: 30px; font-size: 21px; padding: 11px 20px; }
    `,
    scrim: 'linear-gradient(95deg, rgba(8,8,12,0.94) 0%, rgba(8,8,12,0.80) 32%, rgba(8,8,12,0.25) 62%, rgba(8,8,12,0) 82%), linear-gradient(0deg, rgba(8,8,12,0.55) 0%, rgba(8,8,12,0) 45%)',
  },
  {
    name: 'x-post.png',
    w: 1600, h: 900, count: 760,
    layout: ({ pad }) => `
      .content { left: ${pad}px; top: 50%; transform: translateY(-50%); }
      .mark { --gap: 24px; font-size: 150px; margin-bottom: 30px; }
      .tag { font-size: 36px; max-width: 820px; line-height: 1.35; }
      .chip { margin-top: 42px; font-size: 27px; padding: 14px 26px; }
    `,
    scrim: 'linear-gradient(95deg, rgba(8,8,12,0.95) 0%, rgba(8,8,12,0.82) 34%, rgba(8,8,12,0.25) 64%, rgba(8,8,12,0) 84%)',
  },
  {
    // X / Twitter header. Avatar sits bottom-left and mobile crops top/bottom,
    // so branding is anchored right and vertically centered (the safe zone).
    name: 'x-banner.png',
    w: 1500, h: 500, count: 560,
    palette: {
      base0: '#180e2e',
      base1: '#08080c',
      blobs: [
        { x: 0.34, y: 0.45, r: 0.55, color: 'rgba(139,92,246,0.95)' }, // violet, center-left
        { x: 0.16, y: 0.30, r: 0.42, color: 'rgba(56,189,248,0.70)' }, // cyan
        { x: 0.52, y: 0.78, r: 0.45, color: 'rgba(255,45,85,0.85)' }, // brand pink
        { x: 0.70, y: 0.30, r: 0.34, color: 'rgba(255,159,67,0.50)' }, // amber whisper
      ],
    },
    layout: () => `
      .content { right: 96px; top: 50%; transform: translateY(-50%); text-align: right; }
      .mark { --gap: 16px; font-size: 92px; margin-bottom: 16px; justify-content: flex-end; }
      .tag { font-size: 23px; max-width: 540px; line-height: 1.35; margin-left: auto; }
      .chip { margin-top: 24px; font-size: 19px; padding: 10px 18px; }
    `,
    scrim: 'linear-gradient(270deg, rgba(8,8,12,0.95) 0%, rgba(8,8,12,0.82) 28%, rgba(8,8,12,0.30) 58%, rgba(8,8,12,0) 82%)',
  },
  {
    name: 'og-square.png',
    w: 1080, h: 1080, count: 680,
    layout: ({ pad }) => `
      .content { left: ${pad}px; bottom: ${pad}px; right: ${pad}px; }
      .mark { --gap: 20px; font-size: 132px; margin-bottom: 24px; }
      .tag { font-size: 31px; max-width: 760px; line-height: 1.4; }
      .chip { margin-top: 34px; font-size: 24px; padding: 13px 22px; }
    `,
    scrim: 'linear-gradient(0deg, rgba(8,8,12,0.96) 0%, rgba(8,8,12,0.78) 26%, rgba(8,8,12,0.18) 52%, rgba(8,8,12,0) 72%)',
  },
]

const content = `
  <div class="mark"><span class="glyph">▲</span><span class="word">Tri</span></div>
  <div class="tag">Turn any image into low-poly triangulated art — entirely in your browser.</div>
  <div class="chip"><span class="dot"></span>tri-jrnxf-team.vercel.app</div>
`

const browser = await chromium.launch()

for (const card of cards) {
  const pad = Math.round(card.h * 0.085)
  const page = await browser.newPage({
    viewport: { width: card.w, height: card.h },
    deviceScaleFactor: 2,
  })
  await page.goto(PAGE, { waitUntil: 'networkidle' })
  await page.evaluate(async () => { await document.fonts.ready })

  await page.evaluate(
    ({ dims, content, layout, scrim, palette, wireframe }) => {
      const stage = document.getElementById('stage')
      stage.style.width = dims.w + 'px'
      stage.style.height = dims.h + 'px'
      stage.innerHTML = `
        <canvas id="art"></canvas>
        <div class="scrim" style="background:${scrim}"></div>
        <div class="content">${content}</div>
      `
      const style = document.createElement('style')
      style.textContent = layout
      document.head.appendChild(style)
      const canvas = document.getElementById('art')
      window.__renderArt(canvas, {
        w: dims.w * 2, h: dims.h * 2, seed: 7, count: dims.count, palette, wireframe,
      })
    },
    {
      dims: { w: card.w, h: card.h, count: card.count },
      content, layout: card.layout({ pad }), scrim: card.scrim,
      palette: card.palette || palette, wireframe,
    },
  )

  await page.waitForTimeout(120)
  await page.screenshot({ path: join(OUT, card.name), clip: { x: 0, y: 0, width: card.w, height: card.h } })
  console.log('wrote', card.name, `${card.w}x${card.h} @2x`)
  await page.close()
}

await browser.close()
console.log('done')
