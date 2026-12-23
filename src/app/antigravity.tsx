'use client'

// Adapted from React Bits by David Haz (see public/react-bits-license.txt).
// https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Backgrounds/Antigravity
import { useEffect, useRef, useState } from 'react'
import { glassLenses } from './refraction'

// The first three project colors, so dashes do not read as punctuation in white text.
const settings = {
  count: 1000,
  // The clearing around the pointer and the ring at its edge, in world units.
  magnetRadius: 18,
  ringRadius: 16,
  waveSpeed: 0.28,
  size: 1.25,
  follow: 0.05,
  colors: ['#ff9b69', '#62e0ff', '#a6ee93'],
  colorSpeed: 0.05,
  ambient: 0.14,
  opacity: 0.8,
  maxRatio: 2,
}

interface Program {
  program: WebGLProgram
  uniforms: Record<string, WebGLUniformLocation | null>
}

const PIXEL_BUDGET = 2.4e6
const WORLD_HEIGHT = 31.5
const MAX_RIPPLES = 4
const MAX_LENSES = 2

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aSeed;
uniform vec2 uSize;
uniform vec2 uCursor;
uniform float uPixel;
uniform float uRing;
uniform float uMagnet;
uniform float uParticle;
uniform float uAmbient;
uniform float uTime;
uniform float uWave;
uniform float uHue;
uniform float uReveal;
uniform vec3 uColors[3];
uniform vec3 uRipples[${MAX_RIPPLES}];
uniform vec4 uGlass[${MAX_LENSES}];
out vec2 vLocal;
out vec2 vBounds;
out vec3 vColor;
out float vAlpha;

const vec2 corners[4] = vec2[4](vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(-1.0, 1.0), vec2(1.0, 1.0));
const float TAU = 6.28318530718;
const float DEPTH = 0.25;

float flow(vec2 p, float t) {
  vec2 q = p * 6.7;
  q += 0.48 * sin(q.yx * 0.8 + vec2(1.1, -0.75) * t);
  float field = sin(q.x + t) + cos(q.y - 1.23 * t);
  field += 0.65 * sin(dot(q, vec2(0.7, 0.96)) - 1.47 * t);
  field += 0.36 * cos(dot(q, vec2(-1.3, 0.52)) + t * 1.8);
  return smoothstep(-1.40, 2.74, field);
}

void main() {
  float scale = clamp(uSize.x, 0.76 * uSize.y, uSize.y);
  vec2 span = vec2(max(uSize.x, 1.54 * scale), uSize.y);
  vec2 home = (aSeed.xy - 0.5) * span * 1.12;
  vec2 q = home / scale;
  home *= 1.02 + 0.5 * dot(q, q) / (1.0 + dot(q, q));
  vec2 uv = home / scale;
  float z = aSeed.z * 2.0 - 1.0;
  float phase = aSeed.w * TAU;
  float t = uWave;
  vec2 drift = sin(uv.yx * 6.2 + vec2(t, -0.88 * t) + sin(uv * 4.4 - t * 0.76));
  drift += 0.5 * cos(uv * 10.1 + uv.yx * 5.0 + 1.5 * t);
  home += scale * (0.021 * drift + 0.004 * vec2(sin(t + phase), cos(phase - t)));

  // Push the dashes away from the pointer. They grow along a slowly bending ring.
  vec2 focus = (uCursor - 0.5 * uSize) * (1.0 - z * DEPTH * 0.06);
  vec2 delta = home - focus;
  float radius = length(delta);
  vec2 dir = radius > 0.001 ? delta / radius : vec2(1.0, 0.0);
  float angle = atan(dir.y, dir.x);
  float beat = 0.15 * sin(t * 0.92 + 0.5) + 0.105 * cos(t * 1.83);
  float bend = 0.10 * sin(angle * 3.0 + t * 1.35) + 0.075 * sin(angle * 2.0 - t);
  bend += 0.044 * sin(angle * 5.0 - 1.76 * t + 0.7);
  float wave = max(0.24, 1.0 + beat + bend);
  float influence = 1.0 - smoothstep(0.56, 1.14, radius / (max(1.0, uMagnet) * wave));
  float dist = radius * (1.0 + 0.29 * influence);
  float ring = uRing * wave;
  float offset = (dist - ring) / max(ring, scale * 0.12);
  float band = exp(-offset * offset * (offset < 0.0 ? 5.1 : 83.0));
  float base = mix(0.18 + 1.4 * aSeed.z, 1.52, influence);
  float grow = mix(min(1.0, uAmbient * base), 0.92, band);
  vec2 world = 0.5 * uSize + focus + dir * dist;

  // Each press sends a soft wave through the field, anchored at the press.
  vec2 displacement = vec2(0.0);
  float lift = 0.0;
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    float age = uTime - uRipples[i].z;
    if (age >= 1.2) continue;
    vec2 radial = (world - uRipples[i].xy * uSize) / scale;
    float d = length(radial);
    float front = age * (1.55 - 0.5 * age);
    float crest = 1.0 - smoothstep(0.0, 0.12 + 0.06 * age, abs(d - front));
    float strength = crest * smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.18, 1.2, age));
    displacement += radial / max(0.07, d) * strength;
    lift += strength;
  }
  if (lift > 0.0) {
    vec2 push = displacement / (1.0 + 0.4 * lift);
    world += push * (scale * 0.078);
    dir = normalize(dir + push * dot(dir, push) * 3.0);
    grow += (1.16 - grow) * min(lift, 1.0) * 0.85;
  }

  // Bend positions along each rounded lens normal. The lens stretches the inner
  // 44% of its rim to the edge, so dashes in the outer part are out of sight.
  float glint = 0.0;
  float seen = 1.0;
  for (int i = 0; i < ${MAX_LENSES}; i++) {
    vec4 box = uGlass[i];
    if (box.z == 0.0) break;
    vec2 local = world - box.xy;
    if (any(greaterThan(abs(local), box.zw))) continue;
    float r = min(30.0, min(box.z, box.w));
    vec2 n = local - clamp(local, -box.zw + r, box.zw - r);
    float d = length(n);
    if (d <= 0.0 || d > r) continue;
    float source = d / r;
    float low = 0.0;
    float high = 1.0;
    for (int step = 0; step < 8; step++) {
      float middle = 0.5 * (low + high);
      if (middle - 0.56 * smoothstep(0.0, 1.0, middle) < source) low = middle;
      else high = middle;
    }
    world += n / d * (high * r - d);
    glint = smoothstep(0.0, 1.0, high);
    seen = 1.0 - smoothstep(0.40, 0.44, source);
  }

  float pulse = 1.0 + 0.3 * (0.32 * sin(uTime * 3.0 + phase) + 0.5 * (aSeed.w - 0.5));
  float size = uParticle * grow * pulse * (1.0 + z * 0.32 * DEPTH) * smoothstep(0.0, 1.0, uReveal);
  vec2 bounds = vec2(0.5 + 0.23 * min(lift, 1.0), 0.23) * size;
  vec2 local = corners[gl_VertexID] * (bounds + 1.5 / uPixel);
  world += dir * local.x + vec2(-dir.y, dir.x) * local.y;
  gl_Position = vec4(world.x / uSize.x * 2.0 - 1.0, 1.0 - world.y / uSize.y * 2.0, 0.0, 1.0);
  vLocal = local * uPixel;
  vBounds = bounds * uPixel;
  float hue = flow(uv, uHue * 38.0) * 2.0;
  vColor = hue < 1.0 ? mix(uColors[0], uColors[1], hue) : mix(uColors[1], uColors[2], hue - 1.0);
  vAlpha = min(1.0, size * uPixel * 1.1) * seen * (1.0 + 0.6 * glint);
}`

const FRAGMENT = `#version 300 es
precision highp float;
uniform float uOpacity;
in vec2 vLocal;
in vec2 vBounds;
in vec3 vColor;
in float vAlpha;
out vec4 fragColor;

void main() {
  float r = vBounds.y;
  float d = length(vec2(max(abs(vLocal.x) - max(vBounds.x - r, 0.0), 0.0), vLocal.y)) - r;
  float alpha = clamp(0.5 - d, 0.0, 1.0) * min(1.0, vAlpha * uOpacity);
  if (alpha < 0.002) discard;
  fragColor = vec4(vColor * alpha, alpha);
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

// Stagger the rows once. The vertex shader does all later movement.
const buildField = (count: number) => {
  let seed = 1337
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const seeds = new Float32Array(count * 4)
  const columns = Math.max(1, Math.round(Math.sqrt(count * 1.45)))
  const rows = Math.ceil(count / columns)
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / columns)
    const col = i % columns
    seeds[i * 4] = (col + 0.5 + ((row % 2) - 0.5) * 0.5 + (random() - 0.5) * 0.49) / columns
    seeds[i * 4 + 1] = (row + 0.5 + (random() - 0.5) * 0.49) / rows
    seeds[i * 4 + 2] = random()
    seeds[i * 4 + 3] = random()
  }
  return seeds
}

export default function Antigravity() {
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
    const stop = preferences.matches ? undefined : startField(canvas, restart, generation === 0)
    return () => {
      preferences.removeEventListener('change', restart)
      stop?.()
    }
  }, [generation])

  return <canvas ref={canvasRef} className="antigravity" aria-hidden="true" />
}

function startField(canvas: HTMLCanvasElement, onRestored: () => void, intro: boolean) {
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
  const seedBuffer = gl.createBuffer()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, seedBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, buildField(s.count), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0)
  gl.vertexAttribDivisor(0, 1)

  const colors = new Float32Array(
    s.colors.flatMap((hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)),
  )
  const size = { width: 0, height: 0, ratio: 1 }
  const cursor = { x: 0, y: 0 }
  const pointer = { x: 0, y: 0, inside: false, moved: -Infinity }
  const glass = new Float32Array(MAX_LENSES * 4)
  // Each ripple is x and y as fractions of the screen, then its start time.
  const ripples = new Float32Array(MAX_RIPPLES * 3).fill(-2)
  let nextRipple = 0
  let time = 0
  let waveTime = Math.random() * 60
  let hue = 0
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
    cursor.x = size.width ? (cursor.x * cssWidth) / size.width : cssWidth / 2
    cursor.y = size.height ? (cursor.y * cssHeight) / size.height : cssHeight / 2
    size.width = cssWidth
    size.height = cssHeight
    size.ratio = width / cssWidth
  }

  const resize = () => {
    resizePending = true
    wake()
  }

  const frame = (now: number) => {
    raf = 0
    if (resizePending) {
      resizePending = false
      applyResize()
    }
    if (lost) return
    const dt = clamp((now - last) / 1000 || 0, 0, 1 / 12)
    last = Math.max(last, now)
    time += dt
    waveTime += dt * s.waveSpeed * 3.75
    hue += dt * s.colorSpeed
    reveal = Math.min(1, reveal + dt / 1.05)

    // Follow the pointer, then wander around the center once it rests.
    const idleX = 0.15 * Math.sin(time * 0.83) + 0.052 * Math.sin(time * 1.57)
    const idleY = 0.14 * Math.sin(time * 1.08 + 0.6) + 0.052 * Math.sin(time * 1.87)
    const resting = Math.max(0, now - pointer.moved - 1100)
    const influence = pointer.inside ? 0.85 * Math.exp(-resting / 2300) : 0
    const targetX = size.width * (0.5 + idleX * (1 - 0.65 * influence))
    const targetY = size.height * (0.5 + idleY * (1 - 0.65 * influence))
    const ease = 1 - Math.pow(1 - s.follow, dt * 45)
    cursor.x += (targetX + (pointer.x - size.width / 2) * influence - cursor.x) * ease
    cursor.y += (targetY + (pointer.y - size.height / 2) * influence - cursor.y) * ease

    // The library has a rail and a moving layout lens, or one floating picker.
    glass.fill(0)
    let offset = 0
    for (const surface of glassLenses) {
      const box = surface.getBoundingClientRect()
      if (!box.width || !box.height || box.bottom < 0 || box.top > size.height) continue
      glass[offset++] = box.left + box.width / 2
      glass[offset++] = box.top + box.height / 2
      glass[offset++] = box.width / 2
      glass[offset++] = box.height / 2
      if (offset === glass.length) break
    }

    const unit = clamp(size.width, 0.76 * size.height, size.height) / WORLD_HEIGHT
    const length = Math.max(4, Math.min(0.76 + size.width * 0.0042, size.height * 0.0089, 10))
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(shader.program)
    gl.bindVertexArray(vao)
    const u = shader.uniforms
    gl.uniform2f(u.uSize, size.width, size.height)
    gl.uniform1f(u.uPixel, size.ratio)
    gl.uniform2f(u.uCursor, cursor.x, cursor.y)
    gl.uniform1f(u.uRing, s.ringRadius * unit)
    gl.uniform1f(u.uMagnet, s.magnetRadius * unit)
    gl.uniform1f(u.uParticle, s.size * length)
    gl.uniform1f(u.uAmbient, s.ambient)
    gl.uniform1f(u.uTime, time)
    gl.uniform1f(u.uWave, waveTime)
    gl.uniform1f(u.uHue, hue)
    gl.uniform1f(u.uReveal, reveal)
    gl.uniform1f(u.uOpacity, s.opacity)
    gl.uniform3fv(u.uColors, colors)
    gl.uniform3fv(u.uRipples, ripples)
    gl.uniform4fv(u.uGlass, glass)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.count)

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
    pointer.moved = performance.now()
  }
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || !size.width) return
    onPointerMove(event)
    ripples[nextRipple] = event.clientX / size.width
    ripples[nextRipple + 1] = event.clientY / size.height
    ripples[nextRipple + 2] = time
    nextRipple = (nextRipple + 3) % ripples.length
  }
  const onLeave = () => {
    pointer.inside = false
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
      gl.deleteBuffer(seedBuffer)
      gl.deleteVertexArray(vao)
      gl.deleteProgram(shader.program)
    }
  }
}
