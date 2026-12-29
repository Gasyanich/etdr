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

function wraith(scene: Scene, root: TransformNode) {
  function surface(hex: string, glow: number) {
    const paint = new StandardMaterial('shroud', scene)
    paint.diffuseColor = Color3.FromHexString(hex).scale(0.26)
    paint.emissiveColor = Color3.FromHexString(hex).scale(glow)
    paint.specularColor = Color3.Black()
    return paint
  }
  const shade = surface('#2a1e45', 0.19)
  const spirit = surface('#77ffba', 0.86)
  const cloak = surface('#328684', 0.3)
  const body = new TransformNode('spirit', scene)
  body.parent = root
  function cone(paint: StandardMaterial, y: number, height: number, bottom: number, top: number) {
    const part = CreateCylinder('hood', { height, diameterBottom: bottom, diameterTop: top, tessellation: 7 }, scene)
    part.material = paint
    part.parent = body
    part.position.y = y
    return part
  }
  cone(cloak, 0, 4.8, 0, 3.4)
  cone(shade, 2.55, 2.4, 3.9, 1.65)
  cone(spirit, 1.8, 0.48, 2.4, 2.4).position.z = -0.81
  for (const sign of [-1, 1]) {
    const wing = new TransformNode('wing', scene)
    wing.parent = body
    wing.position.set(sign * 1.12, 1, 0)
    for (let i = 0; i < 4; i++) {
      const part = CreateBox('feather', { width: 4.6 - i * 0.83, height: 0.64, depth: 0.91 }, scene)
      part.parent = wing
      part.material = i === 0 ? spirit : i === 1 ? cloak : shade
      part.position.set(sign * (2.1 - i * 0.39), 0.65 - i * 0.56, i * 0.49)
      part.rotation.z = sign * 0.37
    }
  }
}

function template(scene: Scene, kind: EnemyKind) {
  const root = new TransformNode(kind, scene)
  if (kind === 'Wraith') wraith(scene, root)
  else groundActor(scene, root, kind)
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

function groundActor(scene: Scene, root: TransformNode, kind: keyof typeof models) {
  root.scaling.setAll(scales[kind])
  const tones: Record<string, string> = {
    Tunic: '#582233', Scarf: '#b93228', Band: '#751728', Head: '#899079', Ear: '#777c5f',
    Eye: '#ff7229', Glint: '#ffe3a2', Body: '#67665c', Fist: '#736856', Arm: '#736856',
    Shoulder: '#4d4648', Cap: '#523a32', Wolf: '#393644', WolfHead: '#584f55', Cloak: '#991e35',
    Crown: '#a07f3e', Amethyst: '#f14b1a', Shard: '#ff6225', CrownStone: '#ffce67',
  }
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

    const crystal = ['Amethyst', 'CrownStone', 'Shard', 'Eye', 'Glint'].includes(Name)
    const key = (tones[Name] ?? Color.join(',')) + crystal
    if (!paints.has(key)) {
      const paint = new StandardMaterial(Name, scene)
      const color = tones[Name] ? Color3.FromHexString(tones[Name]) : Color3.FromArray(Color)
      paint.diffuseColor = color.scale(0.35)
      paint.emissiveColor = color.scale(crystal ? 0.83 : 0.14)
      paint.specularColor = Color3.Black()
      paints.set(key, paint)
    }
    part.material = paints.get(key)!
    if (Name === 'Head' && kind !== 'Troll') {
      // Кованая маска с узкой прорезью. Цвет гребня отличает всадника от пехоты.
      const width = Size[0]!
      const steel = new StandardMaterial('iron', scene)
      steel.diffuseColor = Color3.FromHexString('#363745').scale(0.35)
      steel.specularColor = Color3.FromHexString('#342e29')
      const helm = CreateCylinder('iron', {
        height: width * 0.46, diameterBottom: width * 1.12, diameterTop: width * 0.78, tessellation: 8,
      }, scene)
      helm.position.copyFrom(part.position)
      helm.position.y += width * 0.44
      helm.parent = root
      helm.material = steel
      const crest = CreateBox('crest', { width: 0.38, height: width * 0.82, depth: width * 1.12 }, scene)
      crest.position.copyFrom(part.position)
      crest.position.y += width * 0.36
      crest.parent = root
      const brass = new StandardMaterial('crest', scene)
      brass.diffuseColor = Color3.FromHexString(kind === 'Rider' ? '#dc3528' : '#bc8745').scale(0.42)
      crest.material = brass
    }
  }
}

function spawn(source: TransformNode, enemy: Enemy) {
  const root = source.clone(enemy.kind, null)!
  root.setEnabled(true)
  const spirit = root.getChildren().find(node => node.name === 'spirit') as TransformNode | undefined
  const wings = spirit?.getChildTransformNodes().filter(node => node.name === 'wing')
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
      if (spirit && wings) {
        const phase = tick * 0.35 + enemy.id
        spirit.position.y = 6.35 + 0.47 * Math.sin(phase)
        for (const wing of wings) wing.rotation.z = Math.sign(wing.position.x) * (0.56 * Math.cos(phase) - 0.17)
        return
      }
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
