import { Constants } from '@babylonjs/core/Engines/constants'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import '@babylonjs/core/Meshes/thinInstanceMesh'
import type { Scene } from '@babylonjs/core/scene'
import mapUrl from '../../scene/Maps/CrystalDepths.model.json?url'
import vertexSource from './terrain.vert?raw'
import fragmentSource from './terrain.frag?raw'
import { cellSize, height as rows, toWorld, width, type Cell } from './crystalDepths'
import { addScenery } from './scenery'
import { stats, covers, type Tower } from '../placement/rules'
import type { RoadTile } from '../battle/road'

type Triple = [number, number, number]
type Part = {
  Name: string
  Properties: {
    Size: Triple
    Color: Triple
    CFrame: [...Triple, ...Triple, ...Triple, ...Triple]
    Material: string
  }
}
type Model = { Children: { Name: string; Children: Part[] }[] }

// В исходной сцене CFrame хранит строки матрицы вращения. Babylon принимает
// столбцы, каждый умножаем на размер соответствующей стороны единичного куба.
export async function createTerrain(scene: Scene, signal: AbortSignal) {
  const response = await fetch(mapUrl, { signal })
  if (!response.ok) throw new Error(`Map request failed: ${response.status}`)
  const map: Model = await response.json()
  const matrices: number[] = []
  const colors: number[] = []
  const lights: number[] = []
  const halos: number[] = []
  for (const group of map.Children) {
    for (const { Name, Properties } of group.Children) {
      const [x, y, z, a, b, c, d, e, f, g, h, i] = Properties.CFrame
      const [w, height, depth] = Properties.Size
      matrices.push(
        a * w, d * w, g * w, 0,
        b * height, e * height, h * height, 0,
        c * depth, f * depth, i * depth, 0,
        x, y, z, 1,
      )
      const neon = Properties.Material === 'Neon'
      const floor = Name === 'Shelf' || Name === 'Flagstone'
      colors.push(...Properties.Color, neon ? 1 : floor ? 2 : Name === 'Paver' ? 3 : 0)

      // Локальные ореолы у источников света вместо размытия всего кадра.
      if (['Crystal', 'Gills', 'Lantern', 'Flare', 'Seal', 'Rune'].includes(Name)) {
        const size = Math.max(12, 3.6 * Math.max(w, height))
        lights.push(size, 0, 0, 0, 0, size, 0, 0, 0, 0, size, 0, x, y, z, 1)
        halos.push(...Properties.Color, 0.48)
      }
    }
  }

  addScenery(matrices, colors, lights, halos)
  const terrain = CreateBox('CrystalDepths', {}, scene)
  terrain.thinInstanceSetBuffer('matrix', new Float32Array(matrices))
  terrain.thinInstanceSetBuffer('tint', new Float32Array(colors), 4)
  const material = new ShaderMaterial('cave', scene, { vertexSource, fragmentSource }, {
    attributes: ['position', 'normal', 'tint'],
    uniforms: ['viewProjection', 'selection', 'eye', 'grid', 'time'],
    samplers: ['road'],
  })
  const pixels = new Uint8Array(width * rows * 4)
  const road = RawTexture.CreateRGBATexture(pixels, width, rows, scene, false, false, Constants.TEXTURE_NEAREST_SAMPLINGMODE)
  material.setTexture('road', road)
  const grid = [width, rows, cellSize]
  material.setFloats('grid', grid)
  material.setFloats('selection', [0, 0, 0, 0])
  terrain.material = material

  const glow = CreatePlane('glow', {}, scene)
  glow.thinInstanceSetBuffer('matrix', new Float32Array(lights))
  glow.thinInstanceSetBuffer('tint', new Float32Array(halos), 4)
  const light = new ShaderMaterial('light', scene, {
    vertexSource: `
      attribute vec3 position;
      attribute vec4 world0, world3, tint;
      uniform mat4 view, projection;
      uniform float time;
      uniform float selection[4], grid[3];
      uniform sampler2D road;
      varying vec4 color;
      varying vec2 offset;
      void main() {
        color = tint;
        offset = position.xy * 2.0;
        vec4 pos = world3;
        float phase = pos.x * 0.6 + pos.z * 0.34;
        if (tint.a > 1.0) {
          float rise = fract(time * 0.13 + phase);
          pos.y += rise * 30.0;
          pos.x += 1.88 * sin(phase + rise * 5.0);
          color.a = sin(rise * 3.14159);
        } else {
          color.a = abs(tint.a) * (0.92 + 0.24 * sin(time * 2.2 + phase));
          // Отрицательная интенсивность помечает свет от декораций на площадке.
          if (tint.a < 0.0) {
            vec2 uv = pos.xz / (grid[2] * vec2(grid[0],grid[1])) + 0.5;
            float dist = distance(pos.xz, vec2(selection[0], selection[1]));
            if (texture2D(road, uv).a > 0.1 || (selection[2] != 0.0 && dist < 0.5)) color.a = 0.0;
            if (dist < selection[3]) color.a *= 0.38;
          }
        }
        vec4 center = view * pos;
        center.xyz += vec3(position.xy, 0.18) * world0.x;
        gl_Position = projection * center;
      }`,
    fragmentSource: `
      precision highp float;
      varying vec4 color;
      varying vec2 offset;
      void main() {
        float fade = max(0.0, 1.0 - length(offset));
        gl_FragColor = vec4(color.rgb, color.a * fade * fade);
      }`,
  }, {
    attributes: ['position', 'tint'], uniforms: ['view', 'projection', 'time', 'selection', 'grid'],
    samplers: ['road'], needAlphaBlending: true,
  })
  light.backFaceCulling = false
  light.alphaMode = Constants.ALPHA_ADD
  light.setTexture('road', road)
  light.setFloats('grid', grid)
  light.setFloats('selection', [0, 0, 0, 0])
  glow.material = light
  return {
    material,
    animate(seconds: number) {
      material.setFloat('time', seconds)
      light.setFloat('time', seconds)
    },
    update(fields: readonly RoadTile[], placed: readonly Tower[], cell?: Cell, tower?: Tower, invalid = false) {
      const { x, z } = cell ? toWorld(cell) : { x: 0, z: 0 }
      const range = tower ? stats(tower).radius * cellSize : 0
      const selection = [x, z, cell ? (invalid ? -1 : 1) : 0, range]
      material.setFloats('selection', selection)
      light.setFloats('selection', selection)
      // RGB — поверхность, сухой нагрев и покрытие. Альфа — тень у основания постройки.
      pixels.fill(0)
      const offset = (cell: Cell) => ((cell.y - 1) * width + cell.x - 1) * 4
      for (const built of placed) pixels[offset(built.cell) + 3] = built.level * 85
      for (const field of fields) {
        const index = offset(field.cell)
        pixels[index] = field.water ? 255 : field.ice ? 128 : 0
        pixels[index + 1] = field.heated && !field.water ? 255 : 0
        pixels[index + 2] = tower && covers(tower, field.cell) ? 255 : 0
      }
      road.update(pixels)
    },
  }
}
