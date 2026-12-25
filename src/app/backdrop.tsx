'use client'

import { useEffect, useRef } from 'react'

// Adapted from React Bits Grainient by David Haz (see public/react-bits-license.txt).
// https://www.reactbits.dev/backgrounds/grainient
// The settings are those of its demo page, which Scott asked for. Only the colours and
// brightness differ. Options that Slopless never uses are left out.

// Deep water into bright teal, then dimmed until the muted text keeps about 4.5:1 over the
// lightest part. Raising the brightness or the last two colours costs that text its contrast.
const colors = ['#0a0f18', '#0a2740', '#0f6d8f', '#38c6d9', '#d6f6f0']
const brightness = 0.37
const angle = (55 * Math.PI) / 180
const speed = 0.16
const introSeconds = 1.6
// The drift does not need every frame, and each one repaints the glass above it. Following
// the mouse does, or it would trail in steps.
const driftMs = 1000 / 30
const grainMs = 1000 / 24

// The mouse leaves a trail of up to this many pushes, each fading over its life in seconds.
const maxStirs = 24
const stirLife = 1.3
const stirStep = 0.06
const stirPush = 0.05
type Stir = {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  grow: number
  done: boolean
}

// A click turns the colours around it, up to this many at once.
const maxTwirls = 4
const twirlLife = 2.6
type Twirl = { x: number; y: number; age: number; direction: number }

const vertex = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

const field = `#version 300 es
precision highp float;
precision highp int;
const int COUNT = ${colors.length};
const int STIRS = ${maxStirs};
const int TWIRLS = ${maxTwirls};
const float FLOW = 0.8;
const float SILK = 0.35;
uniform float uAspect;
uniform float uTime;
uniform vec3 uRamp[COUNT];
uniform vec2 uDir;
uniform vec4 uStir[STIRS];
uniform float uStirWeight[STIRS];
uniform vec4 uTwirl[TWIRLS];
uniform float uIntro;
in vec2 vUv;
out vec4 outColor;

vec2 hash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy) * 2.0 - 1.0;
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash2(i), f);
  float b = dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return 0.5 + 0.5 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec2 drift(vec2 p, float t) {
  vec2 w1 = vec2(
    noise(p * 0.85 + vec2(t * 0.11, t * 0.07)),
    noise(p * 0.85 + vec2(4.1, 1.7) - vec2(t * 0.08, t * 0.12))
  );
  vec2 w2 = vec2(
    noise(p * 1.55 + w1 * 1.8 + vec2(1.3, 7.1) + t * 0.05),
    noise(p * 1.55 + w1 * 1.8 + vec2(6.4, 2.2) - t * 0.06)
  );
  return (w1 - 0.5) * 1.1 + (w2 - 0.5) * 0.55;
}

float coord(vec2 p) {
  vec2 q = p + vec2(-uDir.y, uDir.x) * uTime * 0.45;
  vec2 w = p + drift(q, uTime) * FLOW * smoothstep(0.0, 1.0, uIntro);
  float extent = uAspect * abs(uDir.x) + abs(uDir.y);
  return dot(w, uDir) / extent + 0.5;
}

vec3 labToRgb(vec3 lab) {
  float l = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
  l = l * l * l;
  m = m * m * m;
  s = s * s * s;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

vec3 encode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  for (int i = 0; i < STIRS; i++) {
    float w = uStirWeight[i];
    if (w <= 0.0) continue;
    vec2 d = p - uStir[i].xy;
    p -= uStir[i].zw * w * exp(-dot(d, d) / 0.045);
  }
  for (int i = 0; i < TWIRLS; i++) {
    float turn = uTwirl[i].z;
    if (turn == 0.0) continue;
    vec2 d = p - uTwirl[i].xy;
    float a = turn * exp(-dot(d, d) / (uTwirl[i].w * uTwirl[i].w));
    p = uTwirl[i].xy + mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
  }
  float raw = coord(p);
  float along = clamp(raw, 0.0, 1.0);
  float scaled = along * float(COUNT - 1);
  int index = int(min(floor(scaled), float(COUNT - 2)));
  vec3 lab = mix(uRamp[index], uRamp[index + 1], smoothstep(0.0, 1.0, scaled - float(index)));

  vec2 grad = vec2(coord(p + vec2(0.004, 0.0)) - raw, coord(p + vec2(0.0, 0.004)) - raw) / 0.004;
  vec3 normal = normalize(vec3(-grad * sin(3.14159265 * along) * SILK * 4.0, 1.0));
  vec3 light = normalize(vec3(-uDir.y, uDir.x, 1.2));
  float diffuse = dot(normal, light) - light.z;
  float sheen = (diffuse * 0.35 + max(diffuse, 0.0) * diffuse * 0.6) * SILK;
  lab = uRamp[0] + (lab - uRamp[0]) * (1.0 + sheen);
  lab = mix(uRamp[0], lab, smoothstep(0.0, 1.0, uIntro * 1.5 - length(vUv - 0.5) * 0.6));
  outColor = vec4(encode(labToRgb(lab)), 1.0);
}`

const grain = `#version 300 es
precision highp float;
uniform sampler2D uField;
uniform float uGrainSize;
uniform float uFrame;
in vec2 vUv;
out vec4 outColor;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float clump(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec3 color = texture(uField, vUv).rgb;
  vec2 pixel = gl_FragCoord.xy + uFrame * vec2(17.0, 59.0);
  float fine = hash(pixel) + hash(pixel + 7.13) - 1.0;
  float coarse = (clump(pixel / uGrainSize) - 0.5) * 2.0;
  float speck = mix(fine, coarse, clamp(uGrainSize - 1.0, 0.0, 1.0) * 0.8);
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color += speck * 0.08 * (0.45 + 2.2 * luma * (1.0 - luma));
  outColor = vec4(clamp(color, 0.0, 1.0) * ${brightness}, 1.0);
}`

/** Oklab, so the blues blend into teal without a muddy band between them. */
function toLab(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

function link(gl: WebGL2RenderingContext, source: string) {
  const program = gl.createProgram()
  for (const [type, code] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, source],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null
}

/** Draws until stopped. Returns null where the browser cannot, which leaves the CSS gradient. */
function paint(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
  })
  const fieldProgram = gl && link(gl, field)
  const grainProgram = gl && link(gl, grain)
  if (!gl || !fieldProgram || !grainProgram) return null

  const vao = gl.createVertexArray()
  const texture = gl.createTexture()
  const buffer = gl.createFramebuffer()
  gl.bindVertexArray(vao)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.useProgram(fieldProgram)
  gl.uniform3fv(gl.getUniformLocation(fieldProgram, 'uRamp'), colors.flatMap(toLab))
  gl.uniform2f(gl.getUniformLocation(fieldProgram, 'uDir'), Math.sin(angle), Math.cos(angle))
  const uAspect = gl.getUniformLocation(fieldProgram, 'uAspect')
  const uTime = gl.getUniformLocation(fieldProgram, 'uTime')
  const uStir = gl.getUniformLocation(fieldProgram, 'uStir')
  const uStirWeight = gl.getUniformLocation(fieldProgram, 'uStirWeight')
  const uTwirl = gl.getUniformLocation(fieldProgram, 'uTwirl')
  const uIntro = gl.getUniformLocation(fieldProgram, 'uIntro')
  const uFrame = gl.getUniformLocation(grainProgram, 'uFrame')
  const uGrainSize = gl.getUniformLocation(grainProgram, 'uGrainSize')

  const still = window.matchMedia('(prefers-reduced-motion: reduce)')
  let time = 0
  let intro = 0
  let grainFrame = 0
  let grainAge = 0
  let last = 0
  let raf = 0
  let half = [1, 1]
  const stirs = new Float32Array(maxStirs * 4)
  const weights = new Float32Array(maxStirs)
  const trail: Stir[] = []
  const turns = new Float32Array(maxTwirls * 4)
  const twirls: Twirl[] = []
  // From the middle of the page, with y up and the page one unit tall, as the shader sees it.
  const mouse = { x: 0, y: 0, easedX: 0, easedY: 0, vx: 0, inside: false }

  /** Follow the mouse a little behind and turn its path into fading pushes. */
  const stir = (seconds: number) => {
    const follow = 1 - Math.exp(-seconds / 0.06)
    const dx = (mouse.x - mouse.easedX) * follow
    const dy = (mouse.y - mouse.easedY) * follow
    mouse.easedX += dx
    mouse.easedY += dy
    const vx = dx / seconds
    const vy = dy / seconds
    mouse.vx = vx
    for (const push of trail) if (push.done) push.age += seconds
    if (mouse.inside && Math.hypot(vx, vy) > 0.02) {
      if (!trail[0] || trail[0].done) {
        trail.unshift({ x: 0, y: 0, vx: 0, vy: 0, age: 0, grow: 0, done: false })
        if (trail.length > maxStirs) trail.pop()
      }
      const grow = Math.min(1, trail[0].grow + seconds / stirStep)
      Object.assign(trail[0], { x: mouse.easedX, y: mouse.easedY, vx, vy, grow, done: grow === 1 })
    } else if (trail[0]) trail[0].done = true
    while (trail.length && trail[trail.length - 1].age > stirLife) trail.pop()
    weights.fill(0)
    trail.forEach((push, i) => {
      const cap = Math.min(1, 2.2 / Math.max(Math.hypot(push.vx, push.vy), 0.001))
      stirs.set([push.x, push.y, push.vx * cap, push.vy * cap], i * 4)
      weights[i] = (1 - push.age / stirLife) ** 2 * push.grow * stirPush
    })
  }

  const twirl = (seconds: number) => {
    for (const each of twirls) each.age += seconds
    while (twirls.length && twirls[twirls.length - 1].age > twirlLife) twirls.pop()
    turns.fill(0)
    twirls.forEach(({ x, y, age, direction }, i) => {
      const strength = Math.min(1, age / 0.18) * (1 - age / twirlLife) ** 2
      turns.set([x, y, direction * 2.4 * strength, 0.16 + 0.1 * Math.min(1, age / 0.5)], i * 4)
    })
  }

  const draw = () => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
    gl.viewport(0, 0, half[0], half[1])
    gl.useProgram(fieldProgram)
    gl.uniform1f(uTime, time)
    gl.uniform4fv(uStir, stirs)
    gl.uniform1fv(uStirWeight, weights)
    gl.uniform4fv(uTwirl, turns)
    gl.uniform1f(uIntro, still.matches ? 1 : intro)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.useProgram(grainProgram)
    gl.uniform1f(uFrame, grainFrame)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const passed = now - last
    const settled = Math.hypot(mouse.x - mouse.easedX, mouse.y - mouse.easedY) < 0.001
    const busy = trail.length || twirls.length || intro < 1 || !settled
    if (last && !busy && passed < driftMs - 2) return
    if (last) {
      const seconds = Math.min(passed, 100) / 1000
      time += seconds * speed
      intro = Math.min(1, intro + seconds / introSeconds)
      grainAge += passed
      if (grainAge > grainMs) {
        grainAge = 0
        grainFrame = (grainFrame + 1) % 97
      }
      stir(seconds)
      twirl(seconds)
    }
    last = now
    draw()
  }
  const run = () => {
    cancelAnimationFrame(raf)
    last = 0
    if (!still.matches && !document.hidden) raf = requestAnimationFrame(frame)
  }
  // Touch is left out: a finger on the page is scrolling it.
  const move = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return
    const { left, top, width, height } = canvas.getBoundingClientRect()
    mouse.x = (event.clientX - left - width / 2) / height
    mouse.y = (top + height / 2 - event.clientY) / height
    // Coming back in from elsewhere is not a stroke across the page.
    if (!mouse.inside) Object.assign(mouse, { easedX: mouse.x, easedY: mouse.y, inside: true })
  }
  const press = (event: PointerEvent) => {
    if (event.pointerType === 'touch' || still.matches) return
    move(event)
    twirls.unshift({ x: mouse.x, y: mouse.y, age: 0, direction: mouse.vx < 0 ? 1 : -1 })
    if (twirls.length > maxTwirls) twirls.pop()
  }
  const leave = () => {
    mouse.inside = false
  }
  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const width = Math.max(1, canvas.clientWidth)
    const height = Math.max(1, canvas.clientHeight)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    // The gradient is soft, so it is worked out at half size. Only the grain is full size.
    half = [Math.ceil(canvas.width / 2), Math.ceil(canvas.height / 2)]
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, half[0], half[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    gl.useProgram(fieldProgram)
    gl.uniform1f(uAspect, width / height)
    gl.useProgram(grainProgram)
    gl.uniform1f(uGrainSize, 1.3 * ratio)
    draw()
  }

  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  still.addEventListener('change', run)
  document.addEventListener('visibilitychange', run)
  window.addEventListener('pointermove', move, { passive: true })
  window.addEventListener('pointerdown', press, { passive: true })
  document.documentElement.addEventListener('pointerleave', leave)
  resize()
  run()
  canvas.dataset.ready = ''
  return () => {
    delete canvas.dataset.ready
    cancelAnimationFrame(raf)
    observer.disconnect()
    still.removeEventListener('change', run)
    document.removeEventListener('visibilitychange', run)
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerdown', press)
    document.documentElement.removeEventListener('pointerleave', leave)
    gl.deleteTexture(texture)
    gl.deleteFramebuffer(buffer)
    gl.deleteVertexArray(vao)
    gl.deleteProgram(fieldProgram)
    gl.deleteProgram(grainProgram)
  }
}

export function Backdrop() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    let stop = paint(canvas)
    // A phone can take the graphics context away. The CSS gradient shows until it returns.
    const lost = (event: Event) => {
      event.preventDefault()
      stop?.()
      stop = null
    }
    const restored = () => {
      stop = paint(canvas)
    }
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restored)
    return () => {
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      stop?.()
    }
  }, [])
  return (
    <div className="backdrop" aria-hidden="true">
      <canvas ref={ref} />
    </div>
  )
}
