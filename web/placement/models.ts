import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'
import '@babylonjs/loaders/glTF/2.0/glTFLoader'
import water from '../../assets/Depths/Water.glb?url'
import ice from '../../assets/Depths/Ice.glb?url'
import fire from '../../assets/Depths/Fire.glb?url'
import lightning from '../../assets/Depths/Lightning.glb?url'
import air from '../../assets/Depths/Air.glb?url'
import { earthTower } from './earthTower'
import Spring from '../../assets/Models/Spring.model.json'
import Geyser from '../../assets/Models/Geyser.model.json'
import Catapult from '../../assets/Models/Catapult.model.json'
import Obelisk from '../../assets/Models/Obelisk.model.json'
import Brazier from '../../assets/Models/Brazier.model.json'
import { toWorld } from '../map/crystalDepths'
import { kinds, type Kind, type Tower } from './rules'

const templates = { Spring, Geyser, Catapult, Obelisk, Brazier }

export async function createTowerModels(scene: Scene) {
  const lights = new HemisphericLight('sky', Vector3.Up(), scene)
  lights.groundColor = new Color3(0.55, 0.55, 0.85)
  lights.intensity = 1.4
  const sun = new DirectionalLight('sun', new Vector3(-1, -2, -2), scene)
  sun.intensity = 1.7
  const [wave, shard, flame, bolt, vortex] = await Promise.all([water, ice, fire, lightning, air].map(async url => {
    const { meshes } = await ImportMeshAsync(url, scene)
    // У GLB режим OPAQUE блокирует прозрачность отдельных копий.
    // Запись глубины оставляет видимой только наружную сторону предпросмотра.
    for (const mesh of meshes) {
      if (!mesh.material) continue
      mesh.material.transparencyMode = null
      mesh.material.needDepthPrePass = true
    }
    const root = meshes[0]!
    root.setEnabled(false)
    return root
  }))
  const sources = { Spring: wave!, Geyser: wave!, Catapult: shard!, Obelisk: flame!, Brazier: flame! }
  const models = new Map<Kind, TransformNode>()
  for (const kind of kinds) {
    const model = new TransformNode(kind, scene)
    models.set(kind, model)
    if (kind === 'Oil' || kind === 'Thorn') {
      earthTower(scene, model, kind)
      continue
    }
    if (kind === 'Storm' || kind === 'Tornado') {
      const mesh = (kind === 'Storm' ? bolt! : vortex!).clone(kind, model)!
      mesh.scaling.setAll(3.2)
      mesh.setEnabled(true)
      continue
    }
    // У GLB начало координат в основании. Боковые детали уже в единицах карты.
    for (const part of templates[kind].Children) {
      if (part.Name === 'Root') continue
      const { Size, CFrame, Material, Color, InitialSize } = part.Properties
      if (InitialSize) {
        const mesh = sources[kind].clone(kind, model)!
        mesh.scaling.setAll(Size[1]! / InitialSize[1]!)
        mesh.setEnabled(true)
        continue
      }
      const box = CreateBox(part.Name, {}, scene)
      box.parent = model
      box.position.copyFromFloats(CFrame[0]!, CFrame[1]!, CFrame[2]!)
      box.rotation.z = Math.atan2(CFrame[6]!, CFrame[3]!)
      box.scaling.copyFromFloats(Size[0]!, Size[1]!, Size[2]!)
      const paint = new StandardMaterial(part.Name, scene)
      paint.specularColor = Color3.Black()
      paint.diffuseColor = Color3.Black()
      if (Material === 'Neon') paint.emissiveColor = Color3.FromArray(Color)
      else paint.diffuseColor = Color3.FromArray(Color).scale(0.3)
      box.material = paint
    }
  }

  return models
}

export async function loadTowers(scene: Scene, canvas: HTMLCanvasElement) {
  const engine = scene.getEngine()
  const models = await createTowerModels(scene)
  // Снимаем карточки тех же моделей один раз, до загрузки ландшафта.
  const portrait = new FreeCamera('portrait', new Vector3(10, 14, 29), scene)
  portrait.setTarget(new Vector3(0, 5, 0))
  portrait.mode = FreeCamera.ORTHOGRAPHIC_CAMERA
  portrait.orthoTop = portrait.orthoRight = 6.7
  portrait.orthoBottom = portrait.orthoLeft = -6.7
  scene.activeCamera = portrait
  scene.clearColor = new Color4(0, 0, 0, 0)
  engine.setSize(144, 144)
  await scene.whenReadyAsync()
  const icons = new Map<Kind, string>()
  for (const [kind, model] of models) {
    for (const other of models.values()) other.setEnabled(other === model)
    scene.render()
    icons.set(kind, canvas.toDataURL())
  }
  portrait.dispose()
  for (const model of models.values()) model.setEnabled(false)

  const placed = new Map<Tower, TransformNode>()
  function display(model: TransformNode, tower: Tower, opacity: number) {
    const { x, z } = toWorld(tower.cell)
    model.position.set(x, 0, z)
    model.setEnabled(true)
    for (const mesh of model.getChildMeshes()) mesh.visibility = opacity
  }
  return {
    icons,
    update(towers: readonly Tower[], ghost?: Tower) {
      for (const [tower, node] of placed) {
        if (!towers.includes(tower)) {
          node.dispose()
          placed.delete(tower)
        }
      }
      for (const tower of towers) {
        if (placed.has(tower)) continue
        const node = models.get(tower.kind)!.clone(tower.kind, null)!
        display(node, tower, 1)
        placed.set(tower, node)
      }
      for (const model of models.values()) model.setEnabled(false)
      if (ghost) display(models.get(ghost.kind)!, ghost, 0.56)
    },
  }
}
