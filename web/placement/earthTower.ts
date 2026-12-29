import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'

// Каменный колодец с золотой оправой. Обе постройки умещаются на площадке 8 × 8.
export function earthTower(scene: Scene, model: TransformNode, kind: 'Oil' | 'Thorn') {
  function material(hex: string, light = 0) {
    const paint = new StandardMaterial(hex, scene)
    const color = Color3.FromHexString(hex)
    paint.diffuseColor = color.scale(0.35)
    paint.emissiveColor = color.scale(light)
    paint.specularColor = Color3.Black()
    return paint
  }
  const basalt = material('#34303a')
  const brass = material('#d69b4c', 0.12)
  const bark = material('#824426')
  const magic = material(kind === 'Oil' ? '#ffa213' : '#bcff47', 0.7)
  function piece(paint: StandardMaterial, y: number, height: number, bottom: number, top: number, x = 0, z = 0, tilt = 0) {
    const mesh = CreateCylinder(kind, { height, diameterTop: top, diameterBottom: bottom, tessellation: 8 }, scene)
    mesh.parent = model
    mesh.material = paint
    mesh.position.set(x, y, z)
    mesh.rotation.z = tilt
    mesh.rotation.y = Math.PI / 8
    return mesh
  }
  piece(basalt, 0.75, 1.5, 7.3, 5.6)
  piece(brass, 1.55, 0.4, 6, 6)
  piece(basalt, 2.4, 1.4, 5, 4)
  piece(magic, 3.1, 0.45, 4.3, 4.3)
  if (kind === 'Oil') {
    piece(basalt, 4, 1.5, 4.2, 6.9)
    piece(brass, 4.8, 0.36, 7, 7)
    piece(material('#21182b'), 5, 0.2, 6.3, 6.3)
    // Капля янтарной смолы над чёрной чашей.
    piece(magic, 6.4, 1.6, 0.8, 2.8)
    piece(magic, 8.5, 2.6, 2.8, 0)
    for (const sign of [-1, 1]) piece(brass, 5.6, 3, 1.35, 0, sign * 2.7, 0, -sign * 0.24)
  } else {
    piece(bark, 5, 4.3, 3.8, 1.9)
    piece(magic, 8.8, 4.3, 2.3, 0)
    for (const sign of [-1, 1]) {
      piece(bark, 6.2, 3.8, 1.9, 1.2, sign * 1.9, 0, -sign * 0.9)
      piece(magic, 8.4, 2.8, 1.45, 0, sign * 3, 0, sign * 0.29)
      piece(magic, 5.1, 2.9, 1.25, 0, sign * 1.45, 1.4, -sign * 0.82)
    }
  }
}
