import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'
import Goblin from '../../assets/Models/Goblin.model.json'
import Rider from '../../assets/Models/Rider.model.json'
import Ogre from '../../assets/Models/Ogre.model.json'
import Troll from '../../assets/Models/Troll.model.json'
import type { EnemyKind } from './waves'
import { atDistance, toWorld } from '../map/crystalDepths'
import type { Enemy } from './combat'

const models = { Goblin, Rider, Ogre, Troll }
const scales = { Goblin: 1.36, Rider: 1.19, Ogre: 1.21, Troll: 1.24 }

function template(scene: Scene, kind: EnemyKind) {
  const root = new TransformNode(kind, scene)
  root.scaling.setAll(scales[kind])
  const paints = new Map<string, StandardMaterial>()
  for (const { Name, Properties: { Shape, Size, CFrame, Color } } of models[kind].Children) {
    if (Name === 'Root') continue
    const part = Shape === 'Ball' ? CreateSphere(Name, { segments: 5 }, scene) :
      Shape === 'Cylinder' ? CreateCylinder(Name, { height: 1, tessellation: 14 }, scene) :
      CreateBox(Name, {}, scene)
    part.parent = root
    part.position.fromArray(CFrame)
    part.scaling.fromArray(Size)
    // Продольная ось цилиндров в исходном шаблоне X, в Babylon Y.
    const rotation = Matrix.FromValues(
      CFrame[3]!, CFrame[6]!, CFrame[9]!, 0,
      CFrame[4]!, CFrame[7]!, CFrame[10]!, 0,
      CFrame[5]!, CFrame[8]!, CFrame[11]!, 0,
      0, 0, 0, 1)
    part.rotationQuaternion = Quaternion.FromRotationMatrix(rotation)
    if (Shape === 'Cylinder') {
      part.scaling.set(Size[1]!, Size[0]!, Size[2]!)
      part.rotationQuaternion.multiplyInPlace(Quaternion.RotationYawPitchRoll(0, 0, -Math.PI / 2))
    }

    const crystal = ['Amethyst', 'CrownStone', 'Shard'].includes(Name)
    const key = Color.join(',') + crystal
    if (!paints.has(key)) {
      const paint = new StandardMaterial(Name, scene)
      const color = Color3.FromArray(Color)
      paint.diffuseColor = color.scale(0.35)
      paint.emissiveColor = color.scale(crystal ? 0.83 : 0.14)
      paint.specularColor = Color3.Black()
      paints.set(key, paint)
    }
    part.material = paints.get(key)!
  }
  const shade = CreateCylinder('shadow', { height: 0.02, diameter: kind === 'Troll' || kind === 'Ogre' ? 5.6 : 3.8, tessellation: 16 }, scene)
  shade.parent = root
  shade.position.y = -0.07
  const paint = new StandardMaterial('shadow', scene)
  paint.diffuseColor = paint.specularColor = Color3.Black()
  paint.alpha = 0.27
  shade.material = paint
  root.setEnabled(false)
  return root
}

function spawn(source: TransformNode, enemy: Enemy) {
  const root = source.clone(enemy.kind, null)!
  root.setEnabled(true)
  const limbs = root.getChildMeshes()
    .filter(part => /Boot$|Fist$|Paw$|Manacle$|Arm$/.test(part.name))
    .map(part => ({ part, origin: part.position.clone() }))
  return {
    root,
    move(distance: number, tick: number) {
      const { x, z } = toWorld(atDistance(distance))
      const a = atDistance(distance - 0.13)
      const b = atDistance(distance + 0.13)
      root.rotation.y = Math.atan2(a.x - b.x, a.y - b.y)
      root.position.set(x, 0.55, z)
      const stride = enemy.nextHit ? 0 : Math.sin(distance * (enemy.kind === 'Goblin' ? 10 : 6))
      // Тролль замахивается перед ударом и возвращает руки после контакта.
      const due = enemy.nextHit === undefined ? Infinity : enemy.nextHit - tick
      const lift = Math.max(0, 1 - Math.abs(due - 3) / (due < 3 ? 3 : 10))
      const sinceHit = enemy.lastHit === undefined ? Infinity : tick - enemy.lastHit
      const strike = Math.max(0, 1 - Math.min(due / 3, sinceHit / 6))
      for (const { part, origin } of limbs) {
        const step = stride * Math.sign(origin.x)
        if (part.name.endsWith('Boot') || part.name.endsWith('Paw')) {
          const walk = step * (origin.z > 0 ? -1 : 1)
          part.position.z = origin.z + 0.4 * walk
          part.position.y = origin.y + 0.24 * Math.max(0, walk)
        } else {
          const reach = part.name.endsWith('Arm') ? 0.35 : 1
          part.position.z = origin.z - reach * (0.45 * step + 1.7 * strike)
          part.position.y = origin.y + reach * (2 * lift + 0.4 * strike)
        }
      }
    },
  }
}

export function createActors(scene: Scene) {
  const sources = new Map<EnemyKind, TransformNode>()
  const actors = new Map<Enemy, ReturnType<typeof spawn>>()
  return (enemies: readonly Enemy[], fraction: number, tick: number) => {
    for (const [enemy, actor] of actors) {
      if (!enemies.includes(enemy)) {
        actor.root.dispose()
        actors.delete(enemy)
      }
    }
    for (const enemy of enemies) {
      if (!sources.has(enemy.kind)) sources.set(enemy.kind, template(scene, enemy.kind))
      if (!actors.has(enemy)) actors.set(enemy, spawn(sources.get(enemy.kind)!, enemy))
      actors.get(enemy)!.move(enemy.renderDistance(fraction), tick)
    }
  }
}
