// Renders the paintbrush frames for the welcome animation from the 3D helper.
// Run after changing public/paintbrush/paintbrush.glb: node --import tsx scripts/intro-frames.mts
import { chromium } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

// Match these with the .intro-brush styles and the frame numbers in paintbrush-intro.ts.
const [width, height, columns, rows] = [340, 440, 8, 5]
const painting = 12
const cheering = 28
const origin = 'http://intro.local'

const scene = `
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
renderer.toneMapping = T.NeutralToneMapping
renderer.setSize(${width * 2}, ${height * 2}, false)
const scene = new T.Scene()
scene.environment = new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.6
const sun = new T.DirectionalLight('#fff1de', 2.2)
const rim = new T.DirectionalLight('#b9c4ff', 1.8)
const camera = new T.PerspectiveCamera(23.6, ${width / height}, 1, 100)
camera.position.set(-0.55, 6.15, 37)
const model = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/paintbrush.glb')
const figure = model.scene
scene.add(sun, rim, figure)
figure.traverse((object) => {
  object.frustumCulled = false
  // The strokes are the orange of the main button, so the paint on the bristles is too.
  if (object.isMesh && object.material.name === 'Wet paint') {
    object.material.vertexColors = false
    object.material.color.set('#ff6d10')
  }
})
window.shot = (clip, time, yaw, turn, kick) => {
  const mixer = new T.AnimationMixer(figure)
  mixer.clipAction(model.animations.find((a) => a.name === clip)).play()
  mixer.setTime(time)
  if (kick !== undefined) {
    const swing = Math.sin(kick * Math.PI * 2)
    for (const [bone, amount] of [['LeftFoot', 0.32], ['RightFoot', -0.28], ['LeftArm', 0.3], ['RightArm', 0.16]])
      figure.getObjectByName(bone).rotation.z += amount * swing
  }
  figure.rotation.y = yaw
  // The page turns the picture, so turn the lights back to keep them shining from the top left.
  const axis = new T.Vector3(0, 0, 1)
  sun.position.set(-4, 14, 12).applyAxisAngle(axis, turn)
  rim.position.set(6, 9, -9).applyAxisAngle(axis, turn)
  renderer.render(scene, camera)
  mixer.stopAllAction()
  return renderer.domElement.toDataURL('image/png').split(',')[1]
}`

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  page.on('pageerror', (error) => console.error(error))
  await page.route(origin + '/**', async (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: `<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><script type="module">${scene}</script>`,
      })
    const file = pathname.startsWith('/three/')
      ? path.join('node_modules', pathname)
      : 'public/paintbrush/paintbrush.glb'
    await route.fulfill({
      contentType: file.endsWith('.js') ? 'text/javascript' : 'model/gltf-binary',
      body: await readFile(file),
    })
  })
  await page.goto(origin)
  await page.waitForFunction('window.shot')
  const frames = []
  for (let i = 0; i < painting + cheering; i++) {
    const cheer = i - painting
    const call =
      cheer < 0
        ? `shot('Idle', 0, -0.25, -2.1, ${i / painting})`
        : `shot('Celebrate', ${(cheer / cheering) * 2.2}, -0.15, 0)`
    const png = Buffer.from(await page.evaluate<string>(call), 'base64')
    frames.push({
      input: await sharp(png).resize(width, height).png().toBuffer(),
      left: (i % columns) * width,
      top: Math.floor(i / columns) * height,
    })
  }
  await sharp({
    create: {
      width: width * columns,
      height: height * rows,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(frames)
    .webp({ quality: 74, alphaQuality: 80, effort: 6 })
    .toFile('public/intro/brush.webp')
} finally {
  await browser.close()
}
