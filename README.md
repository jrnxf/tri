<div align="center">

# ▲ Tri

**Turn any image into low-poly triangulated art — entirely in your browser.**

No backend. No upload. Just drop an image and watch it shatter into
[Delaunay](https://en.wikipedia.org/wiki/Delaunay_triangulation) triangles.

[**Live demo →**](https://tri-jrnxf-team.vercel.app)

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white)

</div>

---

## How it works

1. **Edge detection** — the image is converted to grayscale, optionally denoised with a
   box blur, then run through a Sobel operator to produce a per-pixel edge-magnitude map.
2. **Point sampling** — sample points are placed with one of three strategies:
   - **Edge** — points cluster on high-contrast edges (inverse-CDF sampling weighted by
     edge magnitude), mixed with uniform fill so flat regions don't collapse.
   - **Random** — uniform random points.
   - **Grid** — a jittered grid.

   Image-border points are always added so triangles cover the full frame.
3. **Triangulation** — the points are fed to [`delaunator`](https://github.com/mapbox/delaunator)
   to compute the Delaunay triangulation.
4. **Color** — each triangle is filled with the source color sampled at its centroid
   (or an average of centroid + edge midpoints).

Everything renders to a `<canvas>`. Export as **2× PNG** or scalable **SVG**.

## Controls

| Group | What you get |
| --- | --- |
| **Distribution** | strategy · point count · jitter |
| **Edge detection** | edge/uniform bias · threshold · sharpness · denoise blur |
| **Color** | centroid vs. average sampling · background color |
| **Wireframe** | show edges / edges-only · color · width · opacity · point overlay |
| **Seed** | deterministic RNG — randomize or reset |

## Develop

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build → dist/
npm run preview
```

## Notes

- Pure Vite SPA — `dist/` is fully static and deploys anywhere (Vercel, Netlify, GitHub Pages).
- Large uploads are downscaled to a 1400px working buffer to keep editing responsive;
  PNG export renders at 2× that buffer.
- Built with **Vite + React + TypeScript + Tailwind**. Only runtime algorithm dependency: `delaunator`.

<div align="center">
<sub>Built by <a href="https://github.com/jrnxf">jrnxf</a> · everything runs client-side</sub>
</div>
