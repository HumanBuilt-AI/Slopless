import {
  AnimationMixer,
  DirectionalLight,
  LoopOnce,
  LoopRepeat,
  NeutralToneMapping,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  WebGLRenderer,
  type AnimationAction,
  type Material,
  type Mesh,
  type Texture,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export type Mood = 'Idle' | 'Greet' | 'Talk' | 'Think' | 'Celebrate'
const once: Mood[] = ['Greet', 'Celebrate']

/**
 * Draws the paintbrush on a transparent canvas. Rejects when the device can't render it smoothly.
 * A peek shows only the head, framed like public/paintbrush/head.webp.
 */
export async function createCharacter(canvas: HTMLCanvasElement, peek = false) {
  const facing = peek ? -0.1 : -0.2
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    failIfMajorPerformanceCaveat: true,
  })
  // Some browsers offer a processor-only renderer without calling it a caveat.
  const gl = renderer.getContext()
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const device = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(device)) {
    renderer.dispose()
    throw Error('3D needs hardware graphics')
  }
  renderer.toneMapping = NeutralToneMapping
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const scene = new Scene()
  const pmrem = new PMREMGenerator(renderer)
  const room = pmrem.fromScene(new RoomEnvironment(), 0.04)
  pmrem.dispose()
  scene.environment = room.texture
  scene.environmentIntensity = 0.6
  const sun = new DirectionalLight('#fff1de', 2.2)
  sun.position.set(-4, 14, 12)
  const rim = new DirectionalLight('#b9c4ff', 1.8)
  rim.position.set(6, 9, -9)
  scene.add(sun, rim)
  // Leaves room above the bristles for the celebration hop.
  const [x, y, angle] = peek ? [-0.45, 8.76, 11.6] : [-0.55, 6.38, 21.6]
  const camera = new PerspectiveCamera(angle, 1, 1, 100)
  camera.position.set(x, y + (peek ? 0 : 1), 37)
  camera.lookAt(x, y, 0)

  let stopped = false
  let request = 0
  function dispose() {
    stopped = true
    cancelAnimationFrame(request)
    scene.traverse((object) => {
      const mesh = object as Mesh
      if (!mesh.isMesh) return
      mesh.geometry.dispose()
      const material = mesh.material as Material
      for (const value of Object.values(material))
        if ((value as Texture | null)?.isTexture) (value as Texture).dispose()
      material.dispose()
    })
    room.dispose()
    renderer.dispose()
  }

  let model
  try {
    model = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .loadAsync('/paintbrush/paintbrush.glb')
  } catch (e) {
    dispose()
    throw e
  }
  const figure = model.scene
  figure.rotation.y = facing
  // Bending joints can carry a limb outside the box it was measured in.
  figure.traverse((object) => (object.frustumCulled = false))
  if (peek) figure.getObjectByName('Limbs')!.visible = false
  scene.add(figure)

  const mixer = new AnimationMixer(figure)
  const actions = new Map<Mood, AnimationAction>()
  for (const clip of model.animations) {
    const name = clip.name as Mood
    const action = mixer.clipAction(clip)
    action.setLoop(once.includes(name) ? LoopOnce : LoopRepeat, Infinity)
    action.clampWhenFinished = true
    actions.set(name, action)
  }
  let current: Mood = 'Idle'
  let resting: Mood = 'Idle'
  actions.get(current)?.play()
  function fade(next: Mood) {
    if (next === current) return
    actions.get(current)?.fadeOut(0.35)
    actions.get(next)?.reset().setEffectiveWeight(1).fadeIn(0.35).play()
    current = next
  }
  mixer.addEventListener('finished', () => fade(resting))

  let width = 0
  let height = 0
  function draw() {
    const { clientWidth, clientHeight } = canvas
    if (!clientWidth || !clientHeight) return
    if (clientWidth !== width || clientHeight !== height) {
      width = clientWidth
      height = clientHeight
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    }
    renderer.render(scene, camera)
  }

  let look = 0
  let last = 0
  function frame(now: number) {
    request = requestAnimationFrame(frame)
    // Thirty frames a second is plenty for a small figure and easier on batteries.
    if (now - last < 31) return
    const seconds = Math.min((now - last) / 1000, 0.1)
    last = now
    mixer.update(seconds)
    figure.rotation.y += (facing + look - figure.rotation.y) * Math.min(1, seconds * 4)
    draw()
  }
  return {
    /** Greet and Celebrate play once, then the figure settles into its last lasting mood. */
    play(mood: Mood) {
      if (!once.includes(mood)) resting = mood
      if (once.includes(current) && !once.includes(mood) && mood === 'Idle') return
      fade(mood)
    },
    /** From -1 at the left edge of the window to 1 at the right. */
    glance(x: number) {
      look = x * 0.35
    },
    run(on: boolean) {
      cancelAnimationFrame(request)
      if (stopped) return
      if (on) {
        last = performance.now()
        request = requestAnimationFrame(frame)
      } else draw()
    },
    dispose,
  }
}
export type Character = Awaited<ReturnType<typeof createCharacter>>
