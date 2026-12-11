import { useEffect, useRef, type FC } from 'react'

/**
 * Subtle falling snow for seasonal (Christmas) pages.
 *
 * A single fixed canvas that never takes clicks. It reacts smoothly to the
 * visitor: scrolling lifts or presses the flakes, a swipe or pointer drag
 * blows a gentle wind across them, and a tap or click puffs them outward.
 * Pushes are small, capped and eased back to a calm fall. The snow fills the
 * whole screen from the first frame and wraps around the edges, so scrolling
 * never leaves an empty patch waiting for new flakes from the top. Pauses when the tab is hidden and is
 * not rendered at all for visitors who prefer reduced motion.
 */

interface Flake {
  x: number
  y: number
  r: number
  speed: number
  sway: number
  phase: number
  alpha: number
  vx: number
  vy: number
}

const MAX_DPR = 2
const MAX_PUSH = 70 // px/s: cap on any flake's extra velocity
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))

const createFlake = (width: number, height: number, anywhere: boolean): Flake => {
  const r = 0.8 + Math.random() * 2.2
  return {
    x: Math.random() * width,
    y: anywhere ? Math.random() * height : -r * 2 - Math.random() * 40,
    r,
    speed: 18 + r * 14 + Math.random() * 10, // px per second
    sway: 8 + Math.random() * 18,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.45 + Math.random() * 0.45,
    vx: 0,
    vy: 0,
  }
}

export const SeasonalSnow: FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || typeof window === 'undefined') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      canvas.style.display = 'none'
      return
    }
    const context = canvas.getContext('2d')
    if (!context) return

    let width = 0
    let height = 0
    let flakes: Flake[] = []
    let frame = 0
    let last = performance.now()
    let wind = 0 // shared horizontal drift (px/s), eases back to 0
    let lastScrollY = window.scrollY
    let lastPointer: { x: number; y: number; t: number } | null = null

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      const target = Math.round(Math.min(110, Math.max(36, (width * height) / 11000)))
      if (flakes.length < target) {
        flakes = flakes.concat(Array.from({ length: target - flakes.length }, () => createFlake(width, height, true)))
      } else {
        flakes = flakes.slice(0, target)
      }
    }

    // Scroll (page and horizontal rails): flakes keep their place on screen a
    // little longer, so the page appears to move through the snow.
    const onScroll = (event: Event) => {
      const target = event.target
      if (target === document || target === window || target === document.documentElement) {
        const dy = window.scrollY - lastScrollY
        lastScrollY = window.scrollY
        // A light parallax: the page scrolls a little faster than the snow.
        const push = clamp(dy, 40) * -0.45
        for (const flake of flakes) flake.vy += push * (0.5 + flake.r / 6)
      } else if (target instanceof HTMLElement) {
        // Horizontal rails: a sideways gust.
        const dx = target.scrollLeft - Number(target.dataset.snowLastLeft ?? target.scrollLeft)
        target.dataset.snowLastLeft = String(target.scrollLeft)
        wind += clamp(dx, 30) * -0.8
      }
    }

    // Swipe / drag / mouse move: wind follows the pointer, flakes near it are nudged.
    const onPointerMove = (event: PointerEvent) => {
      const now = performance.now()
      if (lastPointer) {
        const dt = Math.max(16, now - lastPointer.t) / 1000
        const vx = (event.clientX - lastPointer.x) / dt
        const vy = (event.clientY - lastPointer.y) / dt
        wind += clamp(vx, 600) * 0.012
        for (const flake of flakes) {
          const dx = flake.x - event.clientX
          const dy = flake.y - event.clientY
          const d2 = dx * dx + dy * dy
          if (d2 < 100 * 100) {
            const f = 1 - Math.sqrt(d2) / 100
            flake.vx += clamp(vx, 600) * 0.03 * f
            flake.vy += clamp(vy, 600) * 0.03 * f
          }
        }
      }
      lastPointer = { x: event.clientX, y: event.clientY, t: now }
    }

    // Tap / click: a soft puff outward from the point.
    const onPointerDown = (event: PointerEvent) => {
      lastPointer = { x: event.clientX, y: event.clientY, t: performance.now() }
      for (const flake of flakes) {
        const dx = flake.x - event.clientX
        const dy = flake.y - event.clientY
        const d = Math.sqrt(dx * dx + dy * dy) || 1
        if (d < 150) {
          const f = (1 - d / 150) * 80
          flake.vx += (dx / d) * f
          flake.vy += (dy / d) * f - 10
        }
      }
    }

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const calm = Math.exp(-dt * 1.8) // how fast pushes settle
      wind = clamp(wind * Math.exp(-dt * 1.4), 35)
      context.clearRect(0, 0, width, height)
      for (const flake of flakes) {
        flake.phase += dt * (0.6 + flake.r * 0.15)
        flake.vx = clamp(flake.vx * calm, MAX_PUSH)
        flake.vy = clamp(flake.vy * calm, MAX_PUSH)
        flake.x += (Math.sin(flake.phase) * flake.sway * 0.6 + wind + flake.vx) * dt
        flake.y += (flake.speed + flake.vy) * dt
        // Wrap around so the screen always stays evenly covered.
        if (flake.y > height + 8) {
          Object.assign(flake, createFlake(width, height, false), { y: -8 - Math.random() * 12 })
        } else if (flake.y < -12) {
          flake.y = height + 6
        }
        if (flake.x > width + 8) flake.x = -8
        else if (flake.x < -8) flake.x = width + 8

        context.beginPath()
        context.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2)
        context.fillStyle = `rgba(255, 255, 255, ${flake.alpha})`
        context.fill()
        // A hairline edge keeps the flakes visible on the cream background.
        context.lineWidth = 0.6
        context.strokeStyle = `rgba(120, 138, 160, ${flake.alpha * 0.32})`
        context.stroke()
      }
      frame = window.requestAnimationFrame(step)
    }

    const onVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(frame)
      } else {
        last = performance.now()
        frame = window.requestAnimationFrame(step)
      }
    }

    resize()
    frame = window.requestAnimationFrame(step)
    window.addEventListener('resize', resize)
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
      document.removeEventListener('scroll', onScroll, { capture: true })
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return <canvas ref={canvasRef} className="seasonal-snow" aria-hidden="true" data-testid="seasonal-snow" />
}
