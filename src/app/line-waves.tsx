'use client'

// Adapted from React Bits by David Haz (see public/react-bits-license.txt).
// https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Backgrounds/LineWaves
import { useEffect, useRef, useState } from 'react'
import { waveLenses } from './refraction'

// White lines let the moving Slopless sky supply the color.
const settings = {
  color1: [1, 1, 1],
  color2: [1, 1, 1],
  color3: [1, 1, 1],
  cycleSpeed: 1.8,
  speed: 0.1632,
  lines: 25,
  width: 1.3,
  glow: 0.6,
  brightness: 0.7,
  highlight: 0.82,
  highlightWidth: 1,
  warp: 1,
  scale: 1,
  rotation: (-33 * Math.PI) / 180,
  edge: 0,
  influence: 2,
  opacity: 0.1,
  maxRatio: 2,
}

interface Program {
  program: WebGLProgram
  uniforms: Record<string, WebGLUniformLocation | null>
}

interface Ripple {
  x: number
  y: number
  age: number
}

const PIXEL_BUDGET = 2.4e6
const MAX_RIPPLES = 4

const VERTEX = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() {
  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);
}`

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uPixel;
uniform vec4 uGlass[2];
uniform float uTime;
uniform float uLines;
uniform float uWidth;
uniform float uGlow;
uniform float uBrightness;
uniform float uHighlight;
uniform float uHighlightWidth;
uniform float uWarp;
uniform float uScale;
uniform float uRotation;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;
uniform float uCycle;
uniform float uEdge;
uniform vec4 uMouse;
uniform vec4 uRipples[${MAX_RIPPLES}];
uniform float uReveal;
uniform float uLight;
uniform float uOpacity;
out vec4 fragColor;

vec2 rotate(vec2 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);
}

float smootherstep(float edge0, float edge1, float x) {
  float t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

float bend(vec2 p, float t) {
  vec2 q = p * 2.0 / uScale;
  float w = 0.6 * sin(q.x * 0.55 + t * 0.4 + 0.6 * sin(q.y * 0.9 - t * 0.28));
  w += 0.21 * sin(q.x * 1.3 - t * 0.33 + q.y * 0.8 + 1.3);
  w += 0.12 * sin(q.y * 2.3 + q.x * 0.9 - t * 0.37 + 0.4);
  return w * uWarp * uScale * 0.46;
}

float river(vec2 p, float y, float t) {
  float drift = 0.7 * (0.18 * sin(p.x * 1.6 - t * 0.33 + 0.7) + 0.1 * sin(p.x * 3.1 + t * 0.21));
  float center = 0.5 * (0.2 * sin(t * 0.17) + 0.08 * sin(t * 0.29 + 1.3));
  float width = 0.13 * uHighlightWidth;
  float near = (y - center - drift) / width;
  float far = (y + 0.22 * sin(t * 0.13 + 2.0) - drift * 0.6 + 0.3) / (width * 0.55);
  return max(exp(-near * near), exp(-far * far) * 0.7);
}

vec3 palette(float x) {
  x = fract(x) * 3.0;
  if (x < 1.0) return mix(uColor1, uColor2, smoothstep(0.0, 1.0, x));
  if (x < 2.0) return mix(uColor2, uColor3, smoothstep(1.0, 2.0, x));
  return mix(uColor3, uColor1, smoothstep(2.0, 3.0, x));
}

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 uv = gl_FragCoord.xy / uResolution;
  // Bend the wave coordinates along each rounded lens normal, before shading.
  vec2 pixel = gl_FragCoord.xy / uPixel;
  float glint = 0.0;
  for (int i = 0; i < 2; ++i) {
    vec4 box = uGlass[i];
    if (box.z == 0.0) break;
    vec2 local = pixel - box.xy;
    if (any(greaterThan(abs(local), box.zw))) continue;
    float r = min(30.0, min(box.z, box.w));
    vec2 n = local - clamp(local, -box.zw + r, box.zw - r);
    float d = length(n);
    if (d <= 0.0 || d > r) continue;
    float edge = smoothstep(0.0, 1.0, d / r);
    pixel -= (n / d) * (0.56 * r * edge);
    glint = edge;
  }
  vec2 p = rotate((pixel * uPixel - 0.5 * uResolution) / uResolution.y, uRotation);
  float t = uTime;

  vec2 mouse = rotate(uMouse.xy, uRotation);
  vec2 toMouse = p - mouse;
  float lens = exp(-dot(toMouse, toMouse) / (uMouse.w * uMouse.w));
  p.y -= (p.y - mouse.y) * lens * uMouse.z;

  float ring = 0.0;
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec4 ripple = uRipples[i];
    if (ripple.w <= 0.0) continue;
    float x = (length(p - rotate(ripple.xy, uRotation)) - ripple.z * 0.6) / 0.08;
    float fade = exp(-ripple.z * 1.3) * smoothstep(0.0, 0.12, ripple.z);
    float bump = exp(-x * x);
    p.y -= x * bump * 0.07 * fade;
    ring += bump * fade;
  }

  float w = bend(p, t);
  float y = p.y + w;
  float phi = y * uLines;
  float fw = max(fwidth(phi), 1e-5);
  float crowd = smoothstep(0.18, 0.5, fw);

  float fold = smoothstep(1.3, 2.2, fw * uResolution.y / uLines);
  float shimmer = mix(1.0, smoothstep(0.15, 0.85, noise(vec2(y * 1.6 + t * 0.07, p.x * 0.55 - t * 0.22))), 0.5);
  float lit = max(river(p, y, t), fold * 0.9) * shimmer;
  float light = mix(1.0, 0.07 + 0.93 * lit, uHighlight);
  light += (1.0 - light) * min(lens * step(0.0001, uMouse.z) * 0.9 + ring * 0.6, 1.0);

  float dist = abs(fract(phi + 0.5) - 0.5) / fw;
  float width = uWidth * uPixel * (1.0 + mix(1.5, 0.6, uLight) * lit * uHighlight);
  float cover = clamp(min(dist + width * 0.5, 0.5) - max(dist - width * 0.5, -0.5), 0.0, 1.0);
  cover = mix(cover, min(width * fw, 1.0), crowd);
  float halo = exp(-dist / (2.2 * uPixel)) * (1.0 - crowd) * uGlow;
  float thread = mix(1.0, 0.55 + 0.45 * hash(vec2(floor(phi + 0.5), 7.3)), 0.45 * (1.0 - crowd));

  float span = 0.5 * sqrt(aspect * aspect + 1.0);
  float sweep = -span + (2.0 * span + 0.6) * uReveal;
  float reveal = 1.0 - smoothstep(sweep - 0.6, sweep, p.x);

  float edge = 1.0;
  if (uEdge > 0.0) {
    float ex = min(uv.x, 1.0 - uv.x) * aspect;
    float ey = min(uv.y, 1.0 - uv.y);
    edge = smootherstep(0.0, uEdge * 0.5, ex) * smootherstep(0.0, uEdge * 0.5, ey);
  }

  vec3 tint = palette(y * 0.3 + p.x * 0.2 + uCycle);
  float grain = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;

  if (uLight > 0.5) {
    float low = min(tint.r, min(tint.g, tint.b));
    float chroma = max(tint.r, max(tint.g, tint.b)) - low;
    vec3 hue = (tint - low) / max(chroma, 1e-3);
    vec3 ink = mix(vec3(0.08), hue * 0.56 + 0.06, smoothstep(0.04, 0.2, chroma));
    float alpha = (cover + halo * 0.35) * thread * light * uBrightness * reveal * edge * 0.78 * uOpacity;
    alpha = clamp(alpha + grain, 0.0, 1.0);
    fragColor = vec4(ink * alpha, alpha);
    return;
  }

  float strength = (cover + halo) * thread * light * uBrightness * reveal * edge;
  vec3 color = clamp(tint * strength * uOpacity * (1.0 + 3.0 * glint), 0.0, 1.0);
  float alpha = max(color.r, max(color.g, color.b));
  color = clamp(color + grain, 0.0, 1.0);
  fragColor = vec4(min(color, vec3(alpha)), alpha);
}`

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const compile = (gl: WebGL2RenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(shader))
    gl.deleteShader(shader)
    return null
  }
  return shader
}

const link = (gl: WebGL2RenderingContext): Program | null => {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX)
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT)
  const program = vertex && fragment ? gl.createProgram() : null
  if (!vertex || !fragment || !program) {
    if (vertex) gl.deleteShader(vertex)
    if (fragment) gl.deleteShader(fragment)
    return null
  }
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program))
    gl.deleteProgram(program)
    return null
  }
  const uniforms: Program['uniforms'] = {}
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS)
  for (let index = 0; index < count; index++) {
    const info = gl.getActiveUniform(program, index)
    if (info) uniforms[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(program, info.name)
  }
  return { program, uniforms }
}

export default function LineWaves() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [generation, setGeneration] = useState(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const preferences = window.matchMedia(
      '(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce)',
    )
    const restart = () => setGeneration((value) => value + 1)
    preferences.addEventListener('change', restart)
    const stop = preferences.matches ? undefined : startWaves(canvas, restart, generation === 0)
    return () => {
      preferences.removeEventListener('change', restart)
      stop?.()
    }
  }, [generation])

  return <canvas ref={canvasRef} className="line-waves" aria-hidden="true" />
}

function startWaves(canvas: HTMLCanvasElement, onRestored: () => void, intro: boolean) {
  const s = settings
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
  })
  const shader = gl ? link(gl) : null
  if (!gl || !shader) return

  const vao = gl.createVertexArray()
  const size = { width: 1, height: 1, ratio: 1 }
  const pointer = { x: 0, y: 0, inside: false }
  const lens = { x: 0, y: 0, presence: 0, ready: false }
  const ripples: Ripple[] = []
  const glass = new Float32Array(8)
  const rippleData = new Float32Array(MAX_RIPPLES * 4)
  let time = Math.random() * 60
  let cycle = 0
  let reveal = intro ? 0 : 1
  let raf = 0
  let last = 0
  let pageVisible = document.visibilityState !== 'hidden'
  let lost = false

  let resizePending = false
  const applyResize = () => {
    const rect = canvas.getBoundingClientRect()
    const cssWidth = Math.max(1, rect.width)
    const cssHeight = Math.max(1, rect.height)
    const ratio = Math.min(
      window.devicePixelRatio || 1,
      s.maxRatio,
      Math.sqrt(PIXEL_BUDGET / (cssWidth * cssHeight)),
    )
    const width = Math.max(1, Math.round(cssWidth * ratio))
    const height = Math.max(1, Math.round(cssHeight * ratio))
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    size.width = cssWidth
    size.height = cssHeight
    size.ratio = width / cssWidth
  }

  const resize = () => {
    resizePending = true
    wake()
  }

  const toField = (x: number, y: number) => [
    (x - size.width / 2) / size.height,
    (size.height / 2 - y) / size.height,
  ]

  const frame = (now: number) => {
    raf = 0
    if (resizePending) {
      resizePending = false
      applyResize()
    }
    if (lost) return
    const dt = clamp((now - last) / 1000 || 0, 0, 0.05)
    last = Math.max(last, now)
    time += dt * s.speed * 2.5
    cycle += dt * s.speed * s.cycleSpeed * 0.05
    if (reveal < 1) reveal = Math.min(1, reveal + dt / 1.8)

    const tracking = pointer.inside
    if (tracking) {
      const [x, y] = toField(pointer.x, pointer.y)
      if (!lens.ready) {
        lens.x = x
        lens.y = y
        lens.ready = true
      }
      const follow = 1 - Math.exp(-dt * 10)
      lens.x += (x - lens.x) * follow
      lens.y += (y - lens.y) * follow
    }
    const presence = tracking ? 1 : 0
    lens.presence += (presence - lens.presence) * (1 - Math.exp(-dt * 5))
    if (lens.presence < 0.002 && !tracking) lens.ready = false

    for (let index = ripples.length - 1; index >= 0; index--) {
      ripples[index].age += dt
      if (ripples[index].age > 2.6) ripples.splice(index, 1)
    }
    rippleData.fill(0)
    ripples.forEach((ripple, index) => {
      rippleData[index * 4] = ripple.x
      rippleData[index * 4 + 1] = ripple.y
      rippleData[index * 4 + 2] = ripple.age
      rippleData[index * 4 + 3] = 1
    })

    const eased = 1 - Math.pow(1 - reveal, 3)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.useProgram(shader.program)
    gl.bindVertexArray(vao)
    const u = shader.uniforms
    gl.uniform2f(u.uResolution, canvas.width, canvas.height)
    gl.uniform1f(u.uPixel, size.ratio)
    // The library has a rail and a moving layout lens, or one floating picker.
    glass.fill(0)
    let offset = 0
    for (const surface of waveLenses) {
      const box = surface.getBoundingClientRect()
      if (!box.width || !box.height || box.bottom < 0 || box.top > size.height) continue
      glass[offset++] = box.left + box.width / 2
      glass[offset++] = size.height - box.top - box.height / 2
      glass[offset++] = box.width / 2
      glass[offset++] = box.height / 2
      if (offset === glass.length) break
    }
    gl.uniform4fv(u.uGlass, glass)
    gl.uniform1f(u.uTime, time)
    gl.uniform1f(u.uLines, s.lines)
    gl.uniform1f(u.uWidth, s.width)
    gl.uniform1f(u.uGlow, s.glow)
    gl.uniform1f(u.uBrightness, s.brightness)
    gl.uniform1f(u.uHighlight, s.highlight)
    gl.uniform1f(u.uHighlightWidth, s.highlightWidth)
    gl.uniform1f(u.uWarp, s.warp * (0.25 + 0.75 * eased))
    gl.uniform1f(u.uScale, s.scale)
    gl.uniform1f(u.uRotation, s.rotation)
    gl.uniform3f(u.uColor1, s.color1[0], s.color1[1], s.color1[2])
    gl.uniform3f(u.uColor2, s.color2[0], s.color2[1], s.color2[2])
    gl.uniform3f(u.uColor3, s.color3[0], s.color3[1], s.color3[2])
    gl.uniform1f(u.uCycle, cycle)
    gl.uniform1f(u.uEdge, s.edge)
    gl.uniform4f(u.uMouse, lens.x, lens.y, lens.presence * s.influence * 0.16, 0.2)
    gl.uniform4fv(u.uRipples, rippleData)
    gl.uniform1f(u.uReveal, eased)
    gl.uniform1f(u.uLight, 0)
    gl.uniform1f(u.uOpacity, s.opacity)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    if (pageVisible) raf = requestAnimationFrame(frame)
  }

  const wake = () => {
    if (raf || lost || !pageVisible) return
    last = performance.now()
    raf = requestAnimationFrame(frame)
  }
  // The fixed canvas covers the viewport and never intercepts clicks.
  const onPointerMove = (event: PointerEvent) => {
    pointer.x = event.clientX
    pointer.y = event.clientY
    pointer.inside = true
    wake()
  }
  const onPointerDown = (event: PointerEvent) => {
    const [x, y] = toField(event.clientX, event.clientY)
    ripples.push({ x, y, age: 0 })
    if (ripples.length > MAX_RIPPLES) ripples.shift()
    wake()
  }
  const onLeave = () => {
    pointer.inside = false
    wake()
  }
  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') onLeave()
  }
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('pointerdown', onPointerDown, { passive: true })
  window.addEventListener('pointerup', onPointerUp, { passive: true })
  window.addEventListener('pointercancel', onPointerUp, { passive: true })
  document.documentElement.addEventListener('pointerleave', onLeave)

  const onLost = (event: Event) => {
    event.preventDefault()
    lost = true
    cancelAnimationFrame(raf)
    raf = 0
  }
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)

  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(canvas)

  const onVisibility = () => {
    pageVisible = document.visibilityState !== 'hidden'
    wake()
  }
  document.addEventListener('visibilitychange', onVisibility)

  resize()

  return () => {
    cancelAnimationFrame(raf)
    resizeObserver.disconnect()
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerdown', onPointerDown)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerUp)
    document.documentElement.removeEventListener('pointerleave', onLeave)
    document.removeEventListener('visibilitychange', onVisibility)
    canvas.removeEventListener('webglcontextlost', onLost)
    canvas.removeEventListener('webglcontextrestored', onRestored)
    if (!gl.isContextLost()) {
      gl.deleteVertexArray(vao)
      gl.deleteProgram(shader.program)
    }
  }
}
