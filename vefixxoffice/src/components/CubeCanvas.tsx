import { useEffect, useMemo, useRef, useState } from 'react'

type Vec = [number, number, number]

type Cube = {
  p: Vec
  s: number
  r: Vec
  dir: Vec
  spin: Vec
  accent?: boolean
  from?: Vec
  delay?: number
}

const LIGHT: Vec = (() => {
  const v: Vec = [-0.38, 0.72, 0.58]
  const l = Math.hypot(v[0], v[1], v[2])
  return [v[0] / l, v[1] / l, v[2] / l]
})()

const FACES: number[][] = [
  [0, 1, 2, 3], // +z
  [4, 5, 6, 7], // -z
  [0, 1, 5, 4], // -x
  [3, 2, 6, 7], // +x
  [1, 2, 6, 5], // +y
  [0, 3, 7, 4], // -y
]

function rotX(v: Vec, a: number): Vec {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]
}
function rotY(v: Vec, a: number): Vec {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]
}
function rotZ(v: Vec, a: number): Vec {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]
}
function applyRot(v: Vec, r: Vec): Vec {
  return rotZ(rotY(rotX(v, r[0]), r[1]), r[2])
}
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (a: Vec): Vec => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

function mix(a: number, b: number, t: number) {
  return a + (b - a) * t
}
function rgb(c: [number, number, number]) {
  return `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`
}

export type CubeCanvasProps = {
  mode?: 'cluster' | 'assemble'
  className?: string
  interactive?: boolean
}

export default function CubeCanvas({
  mode = 'cluster',
  className = '',
  interactive = true,
}: CubeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [grabbing, setGrabbing] = useState(false)

  const cubes = useMemo<Cube[]>(() => {
    const half = 0.53
    const out: Cube[] = []
    let n = 0
    for (let x = -1; x <= 1; x += 2) {
      for (let y = -1; y <= 1; y += 2) {
        for (let z = -1; z <= 1; z += 2) {
          const accent = n === 0
          const rnd = (seed: number) => Math.abs((Math.sin(seed * 91.7) * 43758.5453) % 1)
          const len = Math.hypot(x, y, z)
          out.push({
            // perfect 2×2×2 lattice: identical blocks, zero jitter, thin seams
            p: [x * half, y * half, z * half],
            s: 0.98,
            r: [0, 0, 0],
            // direction the block travels when the cube separates
            dir: [x / len, y / len, z / len],
            spin: [rnd(n + 3) * 1.6, rnd(n + 5) * 1.6, rnd(n + 9) * 1.2],
            accent,
            from:
              mode === 'assemble'
                ? [x * 5.2, y * 4.2, z * 3.4 + 2]
                : accent
                  ? [3.6, 2.6, 4.2]
                  : undefined,
            delay: mode === 'assemble' ? n * 0.09 : accent ? 0.25 : 0,
          })
          n++
        }
      }
    }
    return out
  }, [mode])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let w = 0
    let h = 0
    let dpr = 1
    const resize = () => {
      const r = canvas.getBoundingClientRect()
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = r.width
      h = r.height
      canvas.width = Math.max(1, Math.round(w * dpr))
      canvas.height = Math.max(1, Math.round(h * dpr))
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    let rx = -0.5
    let ry = 0.62
    let vx = 0
    let vy = 0
    let dragging = false
    let lastX = 0
    let lastY = 0
    let idle = 0
    const start = performance.now()
    let raf = 0
    let visible = true

    // pause the render loop when the canvas is off-screen or the tab is hidden
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true
      },
      { threshold: 0 },
    )
    io.observe(canvas)
    const onVis = () => {
      visible = document.visibilityState === 'visible' && visible
    }
    document.addEventListener('visibilitychange', onVis)

    const onDown = (e: PointerEvent) => {
      if (!interactive) return
      dragging = true
      lastX = e.clientX
      lastY = e.clientY
      setGrabbing(true)
      canvas.setPointerCapture?.(e.pointerId)
    }
    const onMove = (e: PointerEvent) => {
      if (!dragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      ry += dx * 0.0085
      rx += dy * 0.0085
      vx = dy * 0.0085
      vy = dx * 0.0085
      idle = 0
    }
    const onUp = (e: PointerEvent) => {
      dragging = false
      setGrabbing(false)
      canvas.releasePointerCapture?.(e.pointerId)
    }
    canvas.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if (!visible || document.visibilityState !== 'visible') return
      const t = (now - start) / 1000
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      if (!dragging) {
        rx += vx
        ry += vy
        vx *= 0.93
        vy *= 0.93
        idle += 1
        if (idle > 30 && !reduce) {
          ry += (0.68 + Math.sin(t * 0.28) * 0.52 - ry) * 0.012
          rx += (-0.46 + Math.sin(t * 0.4) * 0.14 - rx) * 0.012
        }
      }
      rx = Math.max(-1.25, Math.min(1.25, rx))

      const cam = 7.4
      const f = Math.min(w, h) * 1.42

      // separation cycle: assembled → apart → assembled
      const cycle = 7.2
      const ph = ((t % cycle) + cycle) % cycle
      const sep =
        ph < 2.4
          ? 0
          : ph < 3.4
            ? easeInOut((ph - 2.4) / 1)
            : ph < 4.3
              ? 1
              : ph < 5.5
                ? 1 - easeInOut((ph - 4.3) / 1.2)
                : 0
      const cx = w / 2
      const cy = h / 2

      type Poly = {
        pts: [number, number][]
        depth: number
        c0: [number, number, number]
        c1: [number, number, number]
        edge: string
        hi: boolean
      }
      const polys: Poly[] = []

      for (const cube of cubes) {
        // fly-in / assemble
        let px = cube.p[0]
        let py = cube.p[1]
        let pz = cube.p[2]
        let spin = 0
        if (cube.from) {
          const k = easeOut(Math.max(0, Math.min(1, (t - (cube.delay ?? 0)) / 1.5)))
          px = mix(cube.from[0], cube.p[0], k)
          py = mix(cube.from[1], cube.p[1], k)
          pz = mix(cube.from[2], cube.p[2], k)
          spin = (1 - k) * 2.4
        }

        // separate, drift apart, then snap back into a perfect cube
        const apart = mode === 'cluster' ? sep : 0
        px += cube.dir[0] * apart * 0.9
        py += cube.dir[1] * apart * 0.9
        pz += cube.dir[2] * apart * 0.9
        const cr: Vec = [
          cube.r[0] + spin + cube.spin[0] * apart,
          cube.r[1] + spin * 0.7 + cube.spin[1] * apart,
          cube.r[2] + spin * 0.4 + cube.spin[2] * apart,
        ]

        const h2 = cube.s / 2
        const local: Vec[] = [
          [-h2, -h2, h2],
          [-h2, h2, h2],
          [h2, h2, h2],
          [h2, -h2, h2],
          [-h2, -h2, -h2],
          [-h2, h2, -h2],
          [h2, h2, -h2],
          [h2, -h2, -h2],
        ]
        const world = local.map((v) => {
          const a = applyRot(v, cr)
          const g = rotY(rotX([a[0] + px, a[1] + py, a[2] + pz], rx), ry)
          return g
        })
        const proj = world.map((v) => {
          const d = cam - v[2]
          return [cx + (v[0] * f) / d, cy - (v[1] * f) / d, d] as [number, number, number]
        })

        const cubeCenter: Vec = rotY(rotX([px, py, pz], rx), ry)
        for (const idx of FACES) {
          const p = idx.map((i) => world[i])
          let n = norm(cross(sub(p[1], p[0]), sub(p[3], p[0])))
          const center: Vec = [
            (p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4,
            (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4,
            (p[0][2] + p[1][2] + p[2][2] + p[3][2]) / 4,
          ]
          // orient the normal outward from the cube centre
          if (dot(n, sub(center, cubeCenter)) < 0) n = [-n[0], -n[1], -n[2]]
          const toCam: Vec = [0 - center[0], 0 - center[1], cam - center[2]]
          if (dot(n, toCam) <= 0) continue

          const diff = Math.max(0, dot(n, LIGHT))
          const down = Math.max(0, -n[1])
          const depth = (proj[idx[0]][2] + proj[idx[1]][2] + proj[idx[2]][2] + proj[idx[3]][2]) / 4

          let c0: [number, number, number]
          let c1: [number, number, number]
          let edge: string
          if (cube.accent) {
            c0 = [mix(11, 92, diff), mix(125, 190, diff), mix(255, 255, diff)]
            c1 = [mix(8, 30, diff), mix(63, 120, diff), mix(174, 255, diff)]
            edge = 'rgba(190,225,255,0.5)'
          } else {
            const base = 8 + diff * 30
            const bounce = down * 150
            c0 = [base + 14 + bounce * 0.12, base + 18 + bounce * 0.46, base + 26 + bounce]
            c1 = [base + bounce * 0.04, base + 3 + bounce * 0.2, base + 10 + bounce * 0.78]
            edge = `rgba(${170 + diff * 60},${205 + diff * 40},255,${0.1 + diff * 0.18})`
          }

          polys.push({
            pts: idx.map((i) => [proj[i][0], proj[i][1]] as [number, number]),
            depth,
            c0,
            c1,
            edge,
            hi: n[1] > 0.6,
          })
        }
      }

      polys.sort((a, b) => b.depth - a.depth)

      const lw = Math.max(1.5, Math.min(w, h) * 0.014)
      for (const poly of polys) {
        const [a, , c] = poly.pts
        const grad = ctx.createLinearGradient(a[0], a[1], c[0], c[1])
        grad.addColorStop(0, rgb(poly.c0))
        grad.addColorStop(1, rgb(poly.c1))
        ctx.beginPath()
        ctx.moveTo(poly.pts[0][0], poly.pts[0][1])
        for (let i = 1; i < poly.pts.length; i++) ctx.lineTo(poly.pts[i][0], poly.pts[i][1])
        ctx.closePath()
        ctx.lineJoin = 'round'
        ctx.fillStyle = grad
        ctx.fill()
        ctx.lineWidth = lw
        ctx.strokeStyle = rgb(poly.c1)
        ctx.stroke()
        ctx.lineWidth = 1
        ctx.strokeStyle = poly.edge
        ctx.stroke()
      }
    }

    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      ro.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [cubes, interactive])

  return (
    <canvas
      ref={canvasRef}
      className={`cgh-cv ${className}`}
      style={{ cursor: grabbing ? 'grabbing' : 'grab' }}
      aria-hidden="true"
    />
  )
}
