import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Engine } from '@babylonjs/core/Engines/engine'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Scene } from '@babylonjs/core/scene'
import '@babylonjs/loaders/glTF/2.0/glTFLoader'

// Смотровая площадка для проверки GLB до переноса карты.
function createStand(scene: Scene) {
  function layer(y: number, height: number, diameter: number, color: string) {
    const mesh = CreateCylinder('platform', { height, diameter, tessellation: 8 }, scene)
    mesh.position.y = y
    mesh.rotation.y = Math.PI / 8
    const material = new StandardMaterial('stone', scene)
    material.diffuseColor = Color3.FromHexString(color).scale(0.28)
    material.specularColor = Color3.Black()
    mesh.material = material
    return material
  }

  layer(-0.43, 0.18, 3.15, '#292e58')
  layer(-0.26, 0.16, 3.55, '#373f75')
  const band = layer(-0.15, 0.06, 3.48, '#000000')
  layer(-0.06, 0.12, 3.6, '#526399')
  layer(0.01, 0.02, 3.33, '#252d5a')
  return band
}

export async function createPreview(canvas: HTMLCanvasElement, urls: string[]) {
  const engine = new Engine(canvas, true)
  try {
    const scene = new Scene(engine)
    scene.clearColor = new Color4(0, 0, 0, 0)
    const camera = new FreeCamera('camera', new Vector3(0, 5, 11), scene)
    camera.setTarget(new Vector3(0, 1.05, 0))
    camera.mode = FreeCamera.ORTHOGRAPHIC_CAMERA
    const sky = new HemisphericLight('sky', Vector3.Up(), scene)
    sky.groundColor = new Color3(0.55, 0.55, 0.85)
    sky.intensity = 1.4
    const sun = new DirectionalLight('sun', new Vector3(-1, -2, -2), scene)
    sun.intensity = 1.7
    const band = createStand(scene)
    const turntable = new TransformNode('turntable', scene)
    turntable.position.y = 0.02

    const models = await Promise.all(urls.map(async url => {
      const { meshes } = await ImportMeshAsync(url, scene)
      const root = meshes[0]
      if (!root) throw new Error(`Пустая модель ${url}`)
      root.parent = turntable
      return root
    }))
    await scene.whenReadyAsync()

    function resize() {
      engine.setHardwareScalingLevel(1 / Math.min(devicePixelRatio, 2))
      engine.resize()
      const aspect = engine.getAspectRatio(camera)
      const height = Math.max(4.65, 4.2 / aspect)
      camera.orthoTop = height / 2
      camera.orthoBottom = -height / 2
      camera.orthoRight = height * aspect / 2
      camera.orthoLeft = -height * aspect / 2
      scene.render()
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    return {
      show(index: number, accent: string) {
        models.forEach((root, i) => root.setEnabled(i === index))
        band.emissiveColor = Color3.FromHexString(accent)
        turntable.rotation.y = -0.35
        scene.render()
      },
      rotate(radians: number) {
        turntable.rotation.y += radians
        scene.render()
      },
      dispose() {
        observer.disconnect()
        engine.dispose()
      },
    }
  } catch (error) {
    engine.dispose()
    throw error
  }
}
