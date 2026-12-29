import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Engine } from '@babylonjs/core/Engines/engine'
import { createTowerModels } from './placement/models'
import type { Kind } from './placement/rules'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Scene } from '@babylonjs/core/scene'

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

  layer(-0.43, 0.18, 3.15, '#272429')
  layer(-0.26, 0.16, 3.55, '#64584e')
  const band = layer(-0.15, 0.06, 3.48, '#000000')
  layer(-0.06, 0.12, 3.6, '#96806a')
  layer(0.01, 0.02, 3.33, '#343239')
  return band
}

export async function createPreview(canvas: HTMLCanvasElement, kinds: readonly Kind[]) {
  const engine = new Engine(canvas, true)
  try {
    const scene = new Scene(engine)
    scene.useRightHandedSystem = true
    scene.clearColor = new Color4(0, 0, 0, 0)
    const camera = new FreeCamera('camera', new Vector3(0, 5, 11), scene)
    camera.setTarget(new Vector3(0, 1.05, 0))
    camera.mode = FreeCamera.ORTHOGRAPHIC_CAMERA
    const band = createStand(scene)
    const turntable = new TransformNode('turntable', scene)
    turntable.position.y = 0.02
    turntable.scaling.setAll(1 / 3.2)
    const templates = await createTowerModels(scene)
    const models = kinds.map(kind => {
      const root = templates.get(kind)!
      root.parent = turntable
      root.setEnabled(false)
      return root
    })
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
