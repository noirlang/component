import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { isBrowser } from '../internal/util'
import { useReducedTransparency } from './refraction'

/*
 * A real glass lens, drawn with WebGL2.
 *
 * WebGL cannot see the page, so a control paints what lies under its lens (its track,
 * fill and labels, read from the live DOM) into a 2D canvas. The shader then looks at
 * that picture through a rounded slab of glass: the rim bends inward, the middle can
 * magnify, red and blue split slightly at the edge, and the rim catches light.
 *
 * One WebGL2 context serves every lens on the page; each control copies the result into
 * its own canvas. A control only draws while it moves or is held. At rest the plain CSS
 * look is back and nothing runs. No WebGL2, reduced transparency or reduced motion:
 * nothing is drawn and the CSS look stays.
 */

export type LensShape = {
  /** Centre, in CSS px, relative to the painted area. */
  x: number
  y: number
  w: number
  h: number
  /** Corner radius in px; larger than half the height makes a pill. */
  r: number
}

export type LensLook = {
  /** Shift at the rim in px. */
  refraction: number
  /** Width of the curved rim in px. */
  bezel: number
  /** Red/blue split at the rim, 0–1. */
  dispersion: number
  /** Magnification of the whole lens, 0 = none, 0.2 = 20 %. */
  magnify: number
  /** Light caught by the rim, 0–1. */
  rim: number
  /** White frost, 0 = clear glass, 1 = an opaque white pill. */
  frost: number
  /** Soft shadow under the lens, 0–1. */
  shadow: number
  /** Colour the frost turns the glass into (any CSS colour). */
  tint: string
}

const VERT = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_src;
uniform vec2 u_res;
uniform vec2 u_c;
uniform vec2 u_half;
uniform vec3 u_tint;
uniform float u_r, u_bezel, u_refr, u_disp, u_mag, u_rim, u_frost, u_shadow, u_dpr;
out vec4 o;

float sdf(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec2 normalAt(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  vec2 n = (q.x > 0.0 && q.y > 0.0) ? normalize(q) : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  return n * vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
}
vec4 S(vec2 px) { return texture(u_src, clamp(px / u_res, vec2(0.0), vec2(1.0))); }

void main() {
  // Pixel position with the origin at the top left, like the 2D canvas it samples.
  vec2 px = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  vec2 p = px - u_c;
  float r = min(u_r, min(u_half.x, u_half.y));
  float d = sdf(p, u_half, r);
  vec4 base = S(px);

  // Soft shadow, a little below the lens.
  float ds = sdf(p - vec2(0.0, 3.0 * u_dpr), u_half, r);
  float sh = u_shadow * 0.32 * (1.0 - smoothstep(-2.0 * u_dpr, 8.0 * u_dpr, ds));
  vec4 outside = base * (1.0 - sh) + vec4(0.0, 0.0, 0.0, sh);
  if (d > 1.0) { o = outside; return; }

  float inside = max(-d, 0.0);
  float t = clamp(1.0 - inside / max(u_bezel, 1.0), 0.0, 1.0); // 1 at the rim
  float prof = 1.0 - sqrt(1.0 - t * t);                       // circular bezel, steep at the rim
  vec2 n = normalAt(p, u_half, r);
  vec2 off = -n * prof * u_refr;                              // look inward: the rim magnifies
  vec2 q = px - p * u_mag + off;
  vec4 g = S(q);
  float rr = S(q + off * u_disp).r;
  float bb = S(q - off * u_disp).b;
  vec4 c = vec4(rr, g.g, bb, g.a);
  c.rgb = min(c.rgb, vec3(c.a));                              // stay premultiplied

  c += (1.0 - c.a) * vec4(0.07);                              // the glass itself
  c = mix(c, vec4(u_tint, 1.0), u_frost);

  vec2 L = normalize(vec2(-0.55, -0.85));
  float lit = max(dot(n, L), 0.0) + 0.45 * max(dot(n, -L), 0.0);
  float rimMask = pow(t, 5.0);
  float light = u_rim * rimMask * (0.25 + 0.75 * lit);
  c.rgb = min(c.rgb + light, vec3(1.0));
  c.a = max(c.a, light);

  float aa = clamp(0.5 - d, 0.0, 1.0);
  o = mix(outside, c, aa);
}`

type Engine = {
  gl: WebGL2RenderingContext
  canvas: HTMLCanvasElement
  u: Record<string, WebGLUniformLocation | null>
  tex: WebGLTexture
}

let engine: Engine | null | undefined

function getEngine(): Engine | null {
  if (engine !== undefined) return engine
  engine = null
  if (!isBrowser) return null
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false })
  if (!gl) return null
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return s
  }
  const prog = gl.createProgram()!
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT))
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG))
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  gl.useProgram(prog)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'a')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const tex = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  const u: Engine['u'] = {}
  for (const k of ['tint', 'src', 'res', 'c', 'half', 'r', 'bezel', 'refr', 'disp', 'mag', 'rim', 'frost', 'shadow', 'dpr']) u[k] = gl.getUniformLocation(prog, `u_${k}`)
  canvas.addEventListener('webglcontextlost', () => (engine = undefined))
  engine = { gl, canvas, u, tex }
  return engine
}

/** WebGL2 is there, so lenses can be drawn. Checked once, on first use. */
export const lensSupported = (): boolean => getEngine() !== null

/** Draws `underlay` seen through `lens` into `target`. Returns false if nothing could be drawn. */
export function drawLens(target: HTMLCanvasElement, underlay: HTMLCanvasElement, lens: LensShape, look: LensLook, dpr: number): boolean {
  const e = getEngine()
  const ctx = target.getContext('2d')
  if (!e || !ctx) return false
  const { gl, canvas, u } = e
  const W = underlay.width
  const H = underlay.height
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W
    canvas.height = H
  }
  gl.viewport(0, 0, W, H)
  gl.bindTexture(gl.TEXTURE_2D, e.tex)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, underlay)
  gl.uniform1i(u.src, 0)
  gl.uniform2f(u.res, W, H)
  gl.uniform2f(u.c, lens.x * dpr, lens.y * dpr)
  gl.uniform2f(u.half, (lens.w / 2) * dpr, (lens.h / 2) * dpr)
  gl.uniform1f(u.r, lens.r * dpr)
  gl.uniform1f(u.bezel, look.bezel * dpr)
  gl.uniform1f(u.refr, look.refraction * dpr)
  gl.uniform1f(u.disp, look.dispersion)
  gl.uniform1f(u.mag, look.magnify)
  gl.uniform1f(u.rim, look.rim)
  gl.uniform1f(u.frost, look.frost)
  gl.uniform1f(u.shadow, look.shadow)
  const [r, g, b] = rgb(look.tint)
  gl.uniform3f(u.tint, r, g, b)
  gl.uniform1f(u.dpr, dpr)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  if (target.width !== W || target.height !== H) {
    target.width = W
    target.height = H
  } else ctx.clearRect(0, 0, W, H)
  ctx.drawImage(canvas, 0, 0)
  return true
}

export const defaultLook: LensLook = { refraction: 8, bezel: 10, dispersion: 0.35, magnify: 0.12, rim: 0.5, frost: 0, shadow: 0.6, tint: '#fff' }

const rgbCache = new Map<string, [number, number, number]>()
/** Any CSS colour to 0–1 RGB, parsed by a 1×1 canvas (cached). */
function rgb(css: string): [number, number, number] {
  const hit = rgbCache.get(css)
  if (hit) return hit
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  c.fillStyle = css
  c.fillRect(0, 0, 1, 1)
  const d = c.getImageData(0, 0, 1, 1).data
  const v: [number, number, number] = [d[0] / 255, d[1] / 255, d[2] / 255]
  if (rgbCache.size > 256) rgbCache.clear() // transitions produce many in-between colours
  rgbCache.set(css, v)
  return v
}

export type LensFrame = { lens: LensShape; look: Partial<LensLook> }

export type LensOptions = {
  /** The lens may be used at all (component prop). */
  enabled: boolean
  /** Draw every frame while true. */
  active: boolean
  /** The drawing reaches this far outside the host, so a swollen lens is not cut off. */
  pad?: number
  /** `inside`: canvas is a child of the host. `fixed`: canvas floats over it (for hosts that cannot have children, like <input>). */
  mount?: 'inside' | 'fixed'
  /** Stacking of the canvas inside the host. */
  z?: number
  /** Paint what lies under the lens, in host CSS px. The context is already offset by `pad` and scaled. */
  paint: (ctx: CanvasRenderingContext2D, host: HTMLElement) => void
  /** Where the lens is this frame, in host CSS px. */
  frame: () => LensFrame
}

const MOTION = '(prefers-reduced-motion: reduce)'

/**
 * Runs a lens over `host` while `active`. While it draws, the host carries
 * `data-lens-live`, so CSS can hide the parts the canvas now paints.
 */
export function useLens(host: RefObject<HTMLElement | null>, opts: LensOptions) {
  const reduced = useReducedTransparency()
  const o = useRef(opts)
  o.current = opts
  const on = opts.enabled && opts.active && !reduced

  useEffect(() => {
    const node = host.current
    if (!on || !node || matchMedia(MOTION).matches || !lensSupported()) return
    const { pad = 0, mount = 'inside', z = 2 } = o.current
    const out = document.createElement('canvas')
    out.setAttribute('aria-hidden', 'true')
    out.className = 'nc-lens-canvas'
    out.style.cssText = `position:${mount === 'fixed' ? 'fixed' : 'absolute'};pointer-events:none;z-index:${mount === 'fixed' ? 2147483000 : z}`
    const under = document.createElement('canvas')
    ;(mount === 'fixed' ? document.body : node).appendChild(out)
    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const dpr = Math.min(2, devicePixelRatio || 1)
      const w = node.offsetWidth + pad * 2
      const h = node.offsetHeight + pad * 2
      if (!w || !h) return
      if (mount === 'fixed') {
        const r = node.getBoundingClientRect()
        out.style.left = `${r.left - pad}px`
        out.style.top = `${r.top - pad}px`
      } else {
        out.style.left = out.style.top = `${-pad - node.clientLeft}px`
      }
      out.style.width = `${w}px`
      out.style.height = `${h}px`
      const W = Math.round(w * dpr)
      const H = Math.round(h * dpr)
      if (under.width !== W || under.height !== H) {
        under.width = W
        under.height = H
      }
      const ctx = under.getContext('2d')
      if (!ctx) return
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, W, H)
      ctx.setTransform(dpr, 0, 0, dpr, pad * dpr, pad * dpr)
      o.current.paint(ctx, node)
      const f = o.current.frame()
      const ok = drawLens(out, under, { ...f.lens, x: f.lens.x + pad, y: f.lens.y + pad }, { ...defaultLook, ...f.look }, dpr)
      if (ok) node.dataset.lensLive = ''
    }
    tick()
    return () => {
      cancelAnimationFrame(raf)
      out.remove()
      delete node.dataset.lensLive
    }
  }, [on, host])
}

/**
 * Keeps a lens running while springs move. `run(...animations)` turns it on and turns it
 * off once the last batch has settled, unless `held.current` says the control is still pressed.
 */
/** Anything with `then`, like the controls Motion's `animate()` returns. */
type Settles = { then: (done: () => void) => unknown }

export function useLensRun() {
  const [active, setActive] = useState(false)
  const held = useRef(false)
  const n = useRef(0)
  const run = useCallback((...anims: Settles[]) => {
    setActive(true)
    const me = ++n.current
    Promise.all(anims.map((a) => new Promise<void>((ok) => void a.then(ok)))).then(() => {
      if (me === n.current && !held.current) setActive(false)
    })
  }, [])
  return { active, run, held }
}

/** Calls `fn` once on the next pointerup or pointercancel anywhere. */
export function onRelease(fn: () => void) {
  const done = () => {
    removeEventListener('pointerup', done)
    removeEventListener('pointercancel', done)
    fn()
  }
  addEventListener('pointerup', done)
  addEventListener('pointercancel', done)
}

/* Small painting helpers shared by the controls. */

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  if (w <= 0 || h <= 0) return
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2))
  ctx.fillStyle = fill
  ctx.fill()
}

/** Paints an element's text where the DOM draws it, with its live colour, font and opacity. */
export function paintText(ctx: CanvasRenderingContext2D, el: Element, origin: DOMRect) {
  const s = getComputedStyle(el)
  const r = el.getBoundingClientRect()
  ctx.save()
  ctx.globalAlpha = Number(s.opacity) || 0
  ctx.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
  ctx.fillStyle = s.color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(el.textContent ?? '', r.left - origin.left + r.width / 2, r.top - origin.top + r.height / 2)
  ctx.restore()
}

export const cssVar = (el: Element, name: string) => getComputedStyle(el).getPropertyValue(name).trim()
