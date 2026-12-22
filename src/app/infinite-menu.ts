// Adapted from React Bits by David Haz (see public/react-bits-license.txt).
// https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Components/InfiniteMenu
//
// Images sit on the inside of a sphere that can be dragged in any direction. Slopless marks the
// selected references, loads images only as they come into view and steps through every reference.

const VERTEX = `#version 300 es
in vec2 aCorner;
in vec4 aTile;
in float aSelected;
uniform vec4 uOrientation;
uniform mat4 uProjection;
uniform float uCamera;
uniform float uRadius;
uniform float uTileRadius;
uniform vec4 uSpin;
uniform float uStretch;
uniform float uShift;
out vec2 vUv;
out float vFront;
flat out float vItem;
flat out float vSelected;

vec3 rotate(vec4 q, vec3 v) {
  vec3 t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}

void main() {
  vec3 center = normalize(rotate(uOrientation, aTile.xyz));
  vec3 reference = abs(center.y) > 0.999 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  vec3 tangent = normalize(cross(reference, center));
  vec3 bitangent = cross(center, tangent);
  float front = max(center.z, 0.0);
  vec3 offset = (tangent * aCorner.x + bitangent * aCorner.y) * uTileRadius * mix(0.5, 1.0, front);
  vec3 motion = cross(uSpin.xyz, center);
  float sweep = length(motion);
  if (sweep > 0.0001) {
    vec3 direction = motion / sweep;
    float amount = min(0.9, uSpin.w * uStretch * 0.12) * sweep;
    offset += direction * dot(offset, direction) * amount;
  }
  vec3 world = normalize(center * uRadius + offset) * uRadius * (1.0 + 0.003 * center.z);
  gl_Position = uProjection * vec4(world.xy, world.z - uCamera, 1.0);
  gl_Position.y += uShift * gl_Position.w;
  vUv = aCorner;
  vFront = center.z;
  vItem = aTile.w;
  vSelected = aSelected;
}`

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
uniform float uCells;
uniform float uInset;
uniform float uRoundness;
uniform float uDim;
uniform float uReveal;
in vec2 vUv;
in float vFront;
flat in float vItem;
flat in float vSelected;
out vec4 outColor;

const vec3 PLACEHOLDER = vec3(0.16, 0.17, 0.3);
const vec3 TONE = vec3(0.03, 0.04, 0.12);

void main() {
  vec2 q = abs(vUv) - (1.0 - uRoundness);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRoundness;
  float aa = max(fwidth(d), 0.0001);
  float mask = 1.0 - smoothstep(-aa, aa, d);
  float alpha = mask * smoothstep(0.02, 0.4, vFront) * uReveal;
  if (alpha < 0.002) discard;
  vec2 cell = vec2(mod(vItem, uCells), floor(vItem / uCells));
  vec2 local = vec2(vUv.x, -vUv.y) * 0.5 + 0.5;
  vec4 sampled = texture(uAtlas, (cell + uInset + local * (1.0 - 2.0 * uInset)) / uCells);
  vec3 color = mix(PLACEHOLDER, sampled.rgb, sampled.a);
  float focus = max(smoothstep(0.93, 0.997, vFront), vSelected);
  color = mix(color, TONE, uDim * (1.0 - focus));
  color = mix(color, vec3(1.0), vSelected * smoothstep(-0.05 - aa, -0.05 + aa, d));
  outColor = vec4(color * alpha, alpha);
}`

const GRID = 12
const RADIUS = 2
const SPAN = Math.tan((30 * Math.PI) / 360)
const TILE_SIZE = 0.63
// Wide enough to show neighbors in the narrow brief panel.
const ZOOM = 1.12
const PULL_BACK = 1
const STRETCH = 0.6
const DRAG = 3
const DWELL = 3
const DIM = 0.5
const LOADS = 4

type Vector = [number, number, number]
type Quaternion = [number, number, number, number]
type Program = {
  program: WebGLProgram
  uniforms: Record<string, WebGLUniformLocation | null>
}

export type InfiniteMenu = {
  step: (direction: 1 | -1) => void
  activate: () => void
  select: (items: number[]) => void
  play: (on: boolean) => void
  destroy: () => void
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const cross = (a: number[], b: number[]): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
function normalize<T extends number[]>(v: T) {
  const length = Math.hypot(...v) || 1
  return v.map((value) => value / length) as T
}
function turn(q: Quaternion, axis: Vector, angle: number) {
  const s = Math.sin(angle / 2)
  const [x, y, z] = axis.map((value) => value * s)
  const w = Math.cos(angle / 2)
  return normalize<Quaternion>([
    w * q[0] + x * q[3] + y * q[2] - z * q[1],
    w * q[1] - x * q[2] + y * q[3] + z * q[0],
    w * q[2] + x * q[1] - y * q[0] + z * q[3],
    w * q[3] - x * q[0] - y * q[1] - z * q[2],
  ])
}
function rotate(q: Quaternion, v: Vector): Vector {
  const t = cross(q, v).map((value) => value * 2)
  const u = cross(q, t)
  return [v[0] + q[3] * t[0] + u[0], v[1] + q[3] * t[1] + u[1], v[2] + q[3] * t[2] + u[2]]
}

function sphere(count: number) {
  const golden = Math.PI * (3 - Math.sqrt(5))
  return Array.from({ length: count }, (_, i): Vector => {
    const y = 1 - (2 * (i + 0.5)) / count
    const ring = Math.sqrt(1 - y * y)
    return [Math.cos(golden * i) * ring, y, Math.sin(golden * i) * ring]
  })
}

/** Spreads the references evenly and keeps copies of the same one apart. */
function assign(tiles: Vector[], items: number) {
  const usage = new Array<number>(items).fill(0)
  const result = new Array<number>(tiles.length).fill(-1)
  tiles.forEach((tile, i) => {
    const near = tiles
      .map((other, j) => [j === i ? -2 : dot(tile, other), j])
      .sort((a, b) => b[0] - a[0])
      .slice(0, 6)
      .map(([, j]) => result[j])
    let pick = -1
    for (let k = 0; k < items; k++) {
      const candidate = (i + k) % items
      if (near.includes(candidate)) continue
      if (pick < 0 || usage[candidate] < usage[pick]) pick = candidate
    }
    if (pick < 0) pick = i % items
    result[i] = pick
    usage[pick]++
  })
  return result
}

function compile(gl: WebGL2RenderingContext): Program | null {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  const uniforms: Program['uniforms'] = {}
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(program, i)!
    uniforms[name] = gl.getUniformLocation(program, name)
  }
  return { program, uniforms }
}

/** Returns null when the browser can't draw it. */
export function createInfiniteMenu(
  root: HTMLElement,
  options: {
    count: number
    load: (item: number) => Promise<Blob>
    onActive: (item: number) => void
    onMoving: (moving: boolean) => void
    onPick: (item: number) => void
    onInteract: () => void
    onRestore: () => void
  },
): InfiniteMenu | null {
  const { count } = options
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
  const shader = gl && compile(gl)
  if (!gl || !shader) return null
  const { program, uniforms } = shader
  root.prepend(canvas)

  // A single reference sits alone, at the size it would have on a sparse sphere.
  const slots = count === 1 ? 6 : clamp(count, 160, 400)
  const tiles = sphere(slots).slice(0, count === 1 ? 1 : slots)
  const items = assign(tiles, count)
  const tileRadius = 0.5 * RADIUS * Math.sqrt((4 * Math.PI) / slots) * TILE_SIZE

  const corners: number[] = []
  const indices: number[] = []
  for (let y = 0; y <= GRID; y++)
    for (let x = 0; x <= GRID; x++) corners.push((x / GRID) * 2 - 1, (y / GRID) * 2 - 1)
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) {
      const i = y * (GRID + 1) + x
      indices.push(i, i + 1, i + GRID + 1, i + 1, i + GRID + 2, i + GRID + 1)
    }

  gl.useProgram(program)
  gl.bindVertexArray(gl.createVertexArray())
  function attribute(name: string, size: number, data: number[], instanced: boolean) {
    const buffer = gl!.createBuffer()
    const location = gl!.getAttribLocation(program, name)
    gl!.bindBuffer(gl!.ARRAY_BUFFER, buffer)
    gl!.bufferData(gl!.ARRAY_BUFFER, new Float32Array(data), gl!.STATIC_DRAW)
    gl!.enableVertexAttribArray(location)
    gl!.vertexAttribPointer(location, size, gl!.FLOAT, false, 0, 0)
    if (instanced) gl!.vertexAttribDivisor(location, 1)
    return buffer
  }
  attribute('aCorner', 2, corners, false)
  attribute(
    'aTile',
    4,
    tiles.flatMap((tile, i) => [...tile, items[i]]),
    true,
  )
  const selection = attribute(
    'aSelected',
    1,
    tiles.map(() => 0),
    true,
  )
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW)

  // Every reference has a square cell in one shared texture.
  const cells = Math.ceil(Math.sqrt(count))
  const cell = clamp(
    Math.floor(Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)) / cells),
    1,
    512,
  )
  const levels = Math.floor(Math.log2(cells * cell)) + 1
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, cells * cell, cells * cell)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.uniform1i(uniforms.uAtlas, 0)
  gl.uniform1f(uniforms.uCells, cells)
  gl.uniform1f(uniforms.uInset, 2 / cell)
  gl.uniform1f(uniforms.uRadius, RADIUS)
  gl.uniform1f(uniforms.uTileRadius, tileRadius)
  gl.uniform1f(uniforms.uStretch, STRETCH)
  gl.uniform1f(uniforms.uRoundness, 0.2)
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.clearColor(0, 0, 0, 0)

  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const drag = { id: -1, x: 0, y: 0, dx: 0, dy: 0, moved: 0, start: 0 }
  let orientation = normalize<Quaternion>([0.08, -0.3, 0, 1])
  let axis: Vector = [0, 1, 0]
  let speed = motion.matches ? 0 : 3.2
  let front = 0
  let target = -1
  let shown = -1
  let moving = true
  let settle = 0
  let reveal = 0
  let camera = 0
  let idle = 0
  let playing = false
  let hovered = false
  let focused = false
  let width = 1
  let height = 1
  let raf = 0
  let timer = 0
  let last = 0
  let visible = true
  let alive = true

  const states = new Array<'waiting' | 'loading' | 'done' | undefined>(count)
  const queue: number[] = []
  let loading = 0
  let mipmaps = false
  const scratch = document.createElement('canvas')
  scratch.width = scratch.height = cell
  const context = scratch.getContext('2d')!
  context.imageSmoothingQuality = 'high'

  async function load(item: number) {
    loading++
    states[item] = 'loading'
    try {
      const bitmap = await createImageBitmap(await options.load(item))
      if (alive && !gl!.isContextLost()) {
        const scale = Math.max(cell / bitmap.width, cell / bitmap.height)
        const w = bitmap.width * scale
        const h = bitmap.height * scale
        context.drawImage(bitmap, (cell - w) / 2, (cell - h) / 2, w, h)
        const x = (item % cells) * cell
        const y = Math.floor(item / cells) * cell
        gl!.texSubImage2D(gl!.TEXTURE_2D, 0, x, y, gl!.RGBA, gl!.UNSIGNED_BYTE, scratch)
        mipmaps = true
      }
      bitmap.close()
    } catch {
      // The tile keeps its placeholder. Its title and button still work.
    }
    loading--
    states[item] = 'done'
    pump()
    wake()
  }
  function pump() {
    while (alive && loading < LOADS && queue.length) load(queue.shift()!)
  }
  function request(item: number) {
    if (states[item]) return
    states[item] = 'waiting'
    queue.push(item)
  }

  const busy = () => drag.id !== -1
  const rest = () => RADIUS + tileRadius / (0.46 * ZOOM * SPAN * Math.min(1, width / height))
  // Leaves room for the title below the centered image.
  const shift = () => Math.min(0.3, 60 / height)

  function best(score: (point: Vector, i: number) => number) {
    let result = -1
    let lowest = Infinity
    tiles.forEach((tile, i) => {
      const value = score(rotate(orientation, tile), i)
      if (value < lowest) {
        lowest = value
        result = i
      }
    })
    return result
  }

  function face(tile: number, amount = 1) {
    const point = rotate(orientation, tiles[tile])
    const angle = Math.acos(clamp(point[2], -1, 1))
    if (angle < 0.0002) return angle
    const around = cross(point, [0, 0, 1])
    // A tile directly behind has no shortest way round, so use the vertical axis.
    const pivot: Vector = Math.hypot(...around) > 1e-6 ? normalize(around) : [0, 1, 0]
    orientation = turn(orientation, pivot, angle * amount)
    return angle
  }

  function go(tile: number) {
    if (tile < 0) return
    target = tile
    speed = 0
    idle = 0
    if (motion.matches) {
      face(tile)
      front = tile
    }
    wake()
  }

  // Visits every reference in order, using the copy closest to that side.
  function step(direction: 1 | -1) {
    const from = target >= 0 ? target : front
    const next = (items[from] + direction + count) % count
    go(
      best(([x, y, z], i) => {
        if (items[i] !== next || i === from) return Infinity
        const distance = Math.acos(clamp(z, -1, 1))
        const align = (x * direction) / (Math.hypot(x, y) || 1)
        return distance * (2.2 - align)
      }),
    )
  }

  function hit(clientX: number, clientY: number) {
    const rect = canvas.getBoundingClientRect()
    const x = (((clientX - rect.left) / rect.width) * 2 - 1) * (rect.width / rect.height)
    const y = 1 - ((clientY - rect.top) / rect.height) * 2 - shift()
    return best(([px, py, pz]) => {
      if (pz < 0.2) return Infinity
      const depth = (camera - pz * RADIUS) * SPAN
      const distance = Math.hypot((px * RADIUS) / depth - x, (py * RADIUS) / depth - y)
      return distance < (tileRadius * (0.5 + 0.5 * pz)) / depth ? distance : Infinity
    })
  }

  function frame(now: number) {
    raf = 0
    if (!alive || !visible || gl!.isContextLost()) return
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60
    last = now

    if (busy()) {
      const length = Math.hypot(drag.dx, drag.dy)
      if (length) {
        const angle = (length / Math.min(width, height)) * 2.6
        const pivot = normalize<Vector>([drag.dy, drag.dx, 0])
        orientation = turn(orientation, pivot, angle)
        const blend = 1 - Math.exp(-dt * 30)
        axis = normalize(axis.map((value, i) => value + (pivot[i] - value) * blend) as Vector)
        speed += (angle / dt - speed) * blend
        drag.dx = drag.dy = 0
      } else speed *= Math.exp(-dt * 14)
      front = best(([, , z]) => -z)
    } else {
      if (motion.matches || speed < 0.0005) speed = 0
      else {
        orientation = turn(orientation, axis, speed * dt)
        speed *= Math.exp(-dt * DRAG)
      }
      front = target >= 0 ? target : best(([, , z]) => -z)
      const pull = clamp(1 - speed / 1.4, 0, 1)
      const amount = motion.matches ? 1 : (1 - Math.exp(-dt * (target >= 0 ? 6 : 8))) * pull
      if (face(front, amount) < 0.0002 && !speed) target = -1
    }

    const offset = Math.acos(clamp(rotate(orientation, tiles[front])[2], -1, 1))
    const wasMoving = moving
    moving = busy() || speed > 0.08 || offset > 0.01
    if (moving !== wasMoving) options.onMoving(moving)
    settle += (Number(!moving) - settle) * (1 - Math.exp(-dt * (moving ? 10 : 3)))
    if (!moving && items[front] !== shown) {
      shown = items[front]
      options.onActive(shown)
    }

    request(items[front])
    // A spin sweeps past most of a large library, so wait for it to slow down.
    const passing = count > 24 && speed > 0.8
    tiles.forEach((tile, i) => {
      if (passing || states[items[i]]) return
      if (rotate(orientation, tile)[2] > 0.75) request(items[i])
    })
    pump()
    if (mipmaps) {
      mipmaps = false
      gl!.generateMipmap(gl!.TEXTURE_2D)
    }
    if (reveal || states[items[front]] === 'done')
      reveal = motion.matches ? 1 : Math.min(1, reveal + dt / 0.7)

    const pulled = motion.matches ? 0 : clamp(busy() ? 1 : speed / 2.2, 0, 1)
    const distance =
      rest() + PULL_BACK * pulled * RADIUS * 1.25 + (motion.matches ? 0 : 1 - reveal) * RADIUS * 1.5
    if (!camera) camera = distance + (motion.matches ? 0 : RADIUS)
    camera += (distance - camera) * (motion.matches ? 1 : 1 - Math.exp(-dt * 4.5))

    const waiting = playing && count > 1 && !moving && !hovered && !focused
    if (waiting) {
      idle += dt
      if (idle >= DWELL) step(1)
    } else idle = 0

    render()
    const settled =
      !moving && Math.abs(distance - camera) < 0.001 && settle > 0.998 && reveal === 1 && target < 0
    if (!settled) wake()
    else {
      last = 0
      if (waiting) {
        clearTimeout(timer)
        const pause = DWELL - idle
        timer = window.setTimeout(() => {
          idle = DWELL
          wake()
        }, pause * 1000)
      }
    }
  }

  function render() {
    const f = 1 / SPAN
    const near = 0.05
    const far = 50
    const depth = (far + near) / (near - far)
    const offset = (2 * far * near) / (near - far)
    gl!.viewport(0, 0, canvas.width, canvas.height)
    gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT)
    gl!.uniform4f(uniforms.uOrientation, ...orientation)
    gl!.uniformMatrix4fv(uniforms.uProjection, false, [
      (f * height) / width,
      0,
      0,
      0,
      0,
      f,
      0,
      0,
      0,
      0,
      depth,
      -1,
      0,
      0,
      offset,
      0,
    ])
    gl!.uniform1f(uniforms.uCamera, camera)
    gl!.uniform4f(uniforms.uSpin, ...axis, motion.matches ? 0 : speed)
    gl!.uniform1f(uniforms.uShift, shift())
    gl!.uniform1f(uniforms.uDim, DIM * (0.45 + 0.55 * settle))
    gl!.uniform1f(uniforms.uReveal, reveal)
    gl!.drawElementsInstanced(gl!.TRIANGLES, indices.length, gl!.UNSIGNED_SHORT, 0, tiles.length)
  }

  function wake() {
    clearTimeout(timer)
    if (!raf && alive && visible) raf = requestAnimationFrame(frame)
  }

  const events = new AbortController()
  const { signal } = events
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return
      canvas.setPointerCapture(e.pointerId)
      Object.assign(drag, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: 0 })
      drag.start = e.timeStamp
      target = -1
      options.onInteract()
      wake()
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId !== drag.id) return
      const dx = e.clientX - drag.x
      const dy = e.clientY - drag.y
      drag.x = e.clientX
      drag.y = e.clientY
      drag.moved += Math.hypot(dx, dy)
      // Ignore the jitter of a tap.
      if (drag.moved < 6) return
      drag.dx += dx
      drag.dy += dy
      wake()
    },
    { signal },
  )
  function release(e: PointerEvent) {
    if (e.pointerId !== drag.id) return
    drag.id = -1
    if (e.type === 'pointerup' && drag.moved < 6 && e.timeStamp - drag.start < 450) {
      const tile = hit(e.clientX, e.clientY)
      if (tile >= 0 && tile === front) options.onPick(items[tile])
      else go(tile)
    }
    wake()
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(name, release, { signal })
  root.addEventListener('pointerenter', (e) => (hovered = e.pointerType === 'mouse'), { signal })
  root.addEventListener(
    'pointerleave',
    () => {
      hovered = false
      wake()
    },
    { signal },
  )
  root.addEventListener(
    'focusin',
    () => (focused = root.matches(':has(:focus-visible), :focus-visible')),
    {
      signal,
    },
  )
  root.addEventListener(
    'focusout',
    () => {
      focused = false
      wake()
    },
    { signal },
  )
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), { signal })
  canvas.addEventListener('webglcontextrestored', options.onRestore, { signal })
  motion.addEventListener('change', wake, { signal })

  const resizing = new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio || 1, 2)
    width = Math.max(1, root.clientWidth)
    height = Math.max(1, root.clientHeight)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    if (camera) render()
    wake()
  })
  resizing.observe(root)
  const visibility = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting
    last = 0
    wake()
  })
  visibility.observe(root)

  // Begin with the first reference.
  target = best(([, , z], i) => (items[i] === 0 ? -z : Infinity))
  wake()

  return {
    step,
    activate: () => options.onPick(items[target >= 0 ? target : front]),
    select(chosen) {
      gl.bindBuffer(gl.ARRAY_BUFFER, selection)
      const data = items.map((item) => Number(chosen.includes(item)))
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(data))
      if (camera) render()
    },
    play(on) {
      playing = on
      wake()
    },
    destroy() {
      alive = false
      cancelAnimationFrame(raf)
      clearTimeout(timer)
      events.abort()
      resizing.disconnect()
      visibility.disconnect()
      canvas.remove()
      // Browsers allow only a few contexts, and the page uses others.
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
