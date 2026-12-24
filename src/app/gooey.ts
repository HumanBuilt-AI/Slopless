// Droplet motion and signed-distance goo from React Bits Gooey Nav by David Haz
// (see public/react-bits-license.txt). Its Classic settings, one color.
// https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Components/GooeyNav
// The canvas shows only while the pill is moving. At rest the pill is plain CSS.
const maxDrops = 32
const maxPills = 5
const margin = 72
const travel = 600
const particles = 15
const variance = 300
const spread = 56
const gooeyness = 0.5
const wobble = 0.5

const vertex = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`

const fragment = `#version 300 es
precision highp float;
uniform float uHeight;
uniform float uRatio;
uniform vec4 uPills[${maxPills}];
uniform vec3 uDrops[${maxDrops}];
uniform vec2 uTails[${maxDrops}];
uniform int uCount;
uniform float uSmooth;
uniform float uRadius;
uniform vec3 uColor;
out vec4 outColor;

float sdPill(vec2 p, vec4 box) {
  float r = min(uRadius, min(box.z, box.w));
  vec2 q = abs(p - box.xy) - box.zw + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float sdCapsule(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

float blend(float a, float b) {
  float h = clamp(0.5 + 0.5 * (b - a) / uSmooth, 0.0, 1.0);
  return mix(b, a, h) - uSmooth * h * (1.0 - h);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uHeight - gl_FragCoord.y) / uRatio;
  float d = 1e5;
  for (int i = 0; i < ${maxPills}; i++) {
    if (uPills[i].z > 0.0) d = blend(d, sdPill(p, uPills[i]));
  }
  for (int i = 0; i < uCount; i++) {
    vec3 drop = uDrops[i];
    d = blend(d, sdCapsule(p, drop.xy, drop.xy - uTails[i], drop.z));
  }
  float body = clamp(0.5 - d * uRatio, 0.0, 1.0);
  outColor = vec4(uColor * body, body);
}`

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const bezier = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d
}

type Box = { x: number; y: number; w: number; h: number }
type Pill = { mass: number; scale: number; velocity: number; outgoing: number }
type Drop = {
  x: number
  y: number
  vx: number
  vy: number
  mass: number
  size: number
  given: number
  source: number
  leave: number
  start: number
  duration: number
  path: number[]
  emerged: number
  absorbed: number
  state: 'waiting' | 'flying' | 'absorbing'
}

function compile(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: false })
  if (!gl) return
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) return
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const position = gl.getAttribLocation(program, 'aPosition')
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
  const at = (name: string) => gl.getUniformLocation(program, name)
  return {
    gl,
    height: at('uHeight'),
    ratio: at('uRatio'),
    pills: at('uPills'),
    drops: at('uDrops'),
    tails: at('uTails'),
    count: at('uCount'),
    smooth: at('uSmooth'),
    radius: at('uRadius'),
    color: at('uColor'),
  }
}

/** Pours the bar's pill from one button to another. `data-gooey` marks the bar while it moves. */
export function gooey(bar: HTMLElement, canvas: HTMLCanvasElement) {
  let pipeline: ReturnType<typeof compile> | null = null
  let boxes: Box[] = []
  let target = -1
  let frame = 0
  let last = 0
  const pills = new Map<number, Pill>()
  const drops: Drop[] = []

  // Compile once, on the first hover or press, so idle bars hold no WebGL context.
  const prepare = () => {
    if (pipeline === null) pipeline = compile(canvas)
    return pipeline
  }

  const stop = () => {
    cancelAnimationFrame(frame)
    frame = 0
    pills.clear()
    drops.length = 0
    delete bar.dataset.gooey
  }

  const lost = () => {
    pipeline = undefined
    stop()
  }

  const measure = ({ gl, ...uniform }: NonNullable<typeof pipeline>) => {
    const pill = getComputedStyle(bar, '::before')
    const y = parseFloat(pill.top)
    const h = parseFloat(pill.height)
    boxes = Array.from(bar.querySelectorAll('button'), (button) => ({
      x: button.offsetLeft,
      y,
      w: button.offsetWidth,
      h,
    }))
    // Drops may leave the bar, but the canvas must not make the page scroll sideways.
    const edge = (bar.closest('dialog') ?? document.documentElement).getBoundingClientRect().right
    const right = Math.max(0, Math.min(margin, edge - bar.getBoundingClientRect().right))
    const width = bar.clientWidth + margin + right
    const height = bar.clientHeight + margin * 2
    const ratio = Math.min(devicePixelRatio || 1, 2)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    canvas.style.cssText = `left:${-margin}px;top:${-margin}px;width:${canvas.width / ratio}px;height:${canvas.height / ratio}px`
    const [r, g, b] = pill.backgroundColor.match(/[\d.]+/g)!.map(Number)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform1f(uniform.height, canvas.height)
    gl.uniform1f(uniform.ratio, ratio)
    gl.uniform1f(uniform.smooth, h * (0.18 + 0.5 * gooeyness))
    gl.uniform1f(uniform.radius, parseFloat(pill.borderTopLeftRadius))
    gl.uniform3f(uniform.color, r / 255, g / 255, b / 255)
  }

  const pillAt = (index: number) => {
    let pill = pills.get(index)
    if (!pill) pills.set(index, (pill = { mass: 0, scale: 0, velocity: 0, outgoing: 0 }))
    return pill
  }

  // Send a drop to the current target on a curve that overshoots both ends.
  const aim = (drop: Drop, now: number, fresh: boolean) => {
    const box = boxes[target]
    const x = box.x + box.w / 2 + (Math.random() - 0.5) * box.w * 0.45
    const y = box.y + box.h / 2 + (Math.random() - 0.5) * box.h * 0.2
    const jitter = ((Math.random() - 0.5) * variance) / 1000
    const out = Math.random() * Math.PI * 2
    const into = Math.random() * Math.PI * 2
    const burst = spread * (0.7 + Math.random() * 0.6) * 1.6
    const swing = spread * (0.55 + Math.random() * 0.55) * 1.5
    drop.start = now
    drop.duration = Math.max(0.15, (travel / 1000) * (0.62 + Math.random() * 0.32) + jitter * 0.6)
    const carry = Math.min(drop.duration / 3, 0.12)
    drop.path = [
      drop.x,
      drop.y,
      drop.x + (fresh ? Math.cos(out) * burst : drop.vx * carry),
      drop.y + (fresh ? Math.sin(out) * burst : drop.vy * carry),
      x + Math.cos(into) * swing,
      y + Math.sin(into) * swing,
      x,
      y,
    ]
    drop.state = 'flying'
  }

  const emit = (from: number, now: number) => {
    const source = pills.get(from)!
    const box = boxes[from]
    const available = source.mass - source.outgoing
    if (available <= 0.002) return
    const count = Math.min(maxDrops - drops.length, Math.max(1, Math.round(particles * available)))
    for (let i = 0; i < count; i++) {
      const mass = available / count
      source.outgoing += mass
      drops.push({
        x: box.x + box.w / 2 + (Math.random() - 0.5) * box.w * 0.6,
        y: box.y + box.h / 2 + (Math.random() - 0.5) * box.h * 0.3,
        vx: 0,
        vy: 0,
        mass,
        size: 0.8 + Math.random() * 0.4,
        given: 0,
        source: from,
        leave: now + Math.random() * travel * 0.16,
        start: 0,
        duration: 0,
        path: [],
        emerged: 0,
        absorbed: 0,
        state: 'waiting',
      })
    }
  }

  const advance = (now: number, dt: number) => {
    const emerge = dt / 0.09
    const absorb = dt / 0.12
    for (const drop of [...drops]) {
      if (drop.state === 'waiting') {
        if (now < drop.leave) continue
        aim(drop, now, true)
      }
      if (drop.state === 'flying') {
        drop.emerged = Math.min(1, drop.emerged + emerge)
        const source = pills.get(drop.source)
        if (source && drop.given < drop.mass) {
          const step = Math.min(drop.mass * emerge, drop.mass - drop.given)
          source.mass = Math.max(0, source.mass - step)
          source.outgoing = Math.max(0, source.outgoing - step)
          drop.given += step
        }
        const t = clamp((now - drop.start) / 1000 / drop.duration)
        const [x0, y0, x1, y1, x2, y2, x3, y3] = drop.path
        const x = bezier(x0, x1, x2, x3, ease(t))
        const y = bezier(y0, y1, y2, y3, ease(t))
        if (dt > 0) {
          drop.vx = (x - drop.x) / dt
          drop.vy = (y - drop.y) / dt
        }
        drop.x = x
        drop.y = y
        if (t >= 1) drop.state = 'absorbing'
      }
      if (drop.state === 'absorbing') {
        const step = Math.min(1 - drop.absorbed, absorb)
        drop.absorbed += step
        drop.vx *= 0.8
        drop.vy *= 0.8
        const host = pillAt(target)
        host.mass = Math.min(1, host.mass + drop.mass * step)
        if (drop.absorbed >= 1) drops.splice(drops.indexOf(drop), 1)
      }
    }

    // Each pill's size follows its share of the liquid on a loose spring.
    const damping = 1 - 0.72 * wobble
    const omega = 26
    const steps = Math.max(1, Math.ceil(dt * 240))
    const h = dt / steps
    for (const [index, pill] of pills) {
      for (let n = 0; n < steps; n++) {
        pill.velocity +=
          (omega * omega * (pill.mass - pill.scale) - 2 * damping * omega * pill.velocity) * h
        pill.scale += pill.velocity * h
      }
      if (
        index !== target &&
        pill.mass <= 0.002 &&
        pill.outgoing <= 0.002 &&
        Math.abs(pill.scale) < 0.004
      )
        pills.delete(index)
    }
  }

  const draw = ({ gl, ...uniform }: NonNullable<typeof pipeline>) => {
    const pillData = new Float32Array(maxPills * 4)
    let slot = 0
    for (const [index, { scale }] of pills) {
      if (scale <= 0.002 || slot === maxPills) continue
      const box = boxes[index]
      const h = box.h * Math.min(1.08, 0.42 + 0.58 * Math.sqrt(scale))
      const w = Math.max(h, box.w * scale ** 0.75)
      pillData.set(
        [box.x + box.w / 2 + margin, box.y + box.h / 2 + margin, w / 2, h / 2],
        slot++ * 4,
      )
    }
    const dropData = new Float32Array(maxDrops * 3)
    const tailData = new Float32Array(maxDrops * 2)
    let count = 0
    for (const drop of drops) {
      if (drop.state === 'waiting') continue
      const radius = 0.26 * boxes[target].h * drop.size * Math.min(drop.emerged, 1 - drop.absorbed)
      if (radius <= 0.05) continue
      const speed = Math.hypot(drop.vx, drop.vy)
      const tail = speed > 0.01 ? Math.min(radius * 1.1, speed * 0.018) / speed : 0
      dropData.set([drop.x + margin, drop.y + margin, radius], count * 3)
      tailData.set([drop.vx * tail, drop.vy * tail], count * 2)
      count++
    }
    gl.uniform4fv(uniform.pills, pillData)
    gl.uniform3fv(uniform.drops, dropData)
    gl.uniform2fv(uniform.tails, tailData)
    gl.uniform1i(uniform.count, count)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  const tick = (now: number) => {
    if (!pipeline) return
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000)
    last = now
    advance(now, dt)
    const host = pillAt(target)
    if (
      !drops.length &&
      pills.size === 1 &&
      Math.abs(host.mass - host.scale) < 0.002 &&
      Math.abs(host.velocity) < 0.02
    ) {
      stop()
      return
    }
    draw(pipeline)
    frame = requestAnimationFrame(tick)
  }

  canvas.addEventListener('webglcontextlost', lost)
  return {
    prepare,
    stop,
    /** Returns false when WebGL is unavailable, so the CSS pill can glide instead. */
    pour(from: number, to: number) {
      const ready = prepare()
      if (!ready) return false
      const now = performance.now()
      if (!frame) {
        measure(ready)
        Object.assign(pillAt(from), { mass: 1, scale: 1 })
        last = now
      }
      target = to
      pillAt(to)
      for (const drop of drops) {
        if (drop.state === 'waiting') continue
        if (drop.state === 'absorbing') {
          drop.mass *= 1 - drop.absorbed
          drop.given = drop.mass
          drop.absorbed = 0
        }
        aim(drop, now, false)
      }
      for (const index of pills.keys()) if (index !== to) emit(index, now)
      bar.dataset.gooey = ''
      draw(ready)
      if (!frame) frame = requestAnimationFrame(tick)
      return true
    },
    destroy() {
      stop()
      canvas.removeEventListener('webglcontextlost', lost)
    },
  }
}
