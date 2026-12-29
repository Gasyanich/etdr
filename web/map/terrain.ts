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

// Камень, металл и источники света подземного святилища.
const palette: Record<string, number> = {
  Shelf: 0x384843, Flagstone: 0x39464a, Lip: 0x535960, Basalt: 0x222632,
  Block: 0x383841, Facet: 0x54505a, Vault: 0x171922, Buttress: 0x242931, Step: 0x393e42,
  Backdrop: 0x10131c, Tooth: 0x141823, Wall: 0x292c36, Rim: 0x393a42, Cornice: 0x42404b, Seam: 0x766050,
  Dark: 0x090d14, Haze: 0x0d292f, Veil: 0x11383d, Shard: 0x335158, Stratum: 0x1d3039,
  Glow: 0x269077, Edge: 0x303339, Column: 0x304445, Light: 0x39c59d, Spire: 0x276458, Flare: 0x68ffbb,
  Stalk: 0x998874, Gills: 0xff9348, Cap: 0x853929, Crown: 0xab4732, Spot: 0xf7ba77, Ledge: 0x3c393b,
  Bed: 0x33343b, Matrix: 0x4c4946, Crystal: 0x358e82, Point: 0x79dabe, Glint: 0xcaf2cc,
  Lantern: 0xffb44e, Walk: 0x60423b, Pillar: 0x443335, Railing: 0x87523b, Chain: 0x211c22,
  Grout: 0x564738, Paver: 0xb5a185, Rope: 0xaf895b, Board: 0x996543, Iron: 0x393037,
  Rune: 0xff8238, Shadow: 0x441d16, Tunnel: 0x0b090f, Threshold: 0xb55027, Ramp: 0x946035,
  Trim: 0x766950, Tower: 0x423e42, Arch: 0x38353b, Gable: 0x60585a, Door: 0x19312e,
  Inlay: 0x37ad8c, Portal: 0x288373, Seal: 0xafffcc, Keystone: 0x7affbb,
}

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
      const hex = group.Name === 'Road' && Name === 'Lip' ? 0xbda989 :
        group.Name === 'Gate' && Name === 'Ramp' ? 0x46aa7e : palette[Name]
      const tint = hex === undefined ? Properties.Color : [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]
      colors.push(...tint, neon ? 1 : floor ? 2 : Name === 'Paver' ? 3 : 0)

      // Локальные ореолы у источников света вместо размытия всего кадра.
      if (['Crystal', 'Gills', 'Lantern', 'Flare', 'Seal', 'Rune'].includes(Name)) {
        const size = Math.max(12, 3.6 * Math.max(w, height))
        lights.push(size, 0, 0, 0, 0, size, 0, 0, 0, 0, size, 0, x, y, z, 1)
        halos.push(...tint, Name === 'Crystal' ? 0.29 : 0.58)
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
        if (tint.a == 3.0) {
          pos.x += 8.0 * sin(time * 0.16 + phase);
          pos.z += 3.2 * cos(time * 0.29 + phase);
          offset.y *= 2.8;
          color.a = 0.20 + 0.085 * sin(time * 0.45 + phase);
        } else if (tint.a > 1.0) {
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
        center.xyz += vec3(position.xy, tint.a == 3.0 ? 0.0 : 0.18) * world0.x;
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
        pixels[index] = field.charged ? 255 : field.water ? 208 : field.ice ? 128 : field.oil ? 48 : 0
        pixels[index + 1] = field.fire ? 255 : field.heated && !field.water ? 144 : 0
        pixels[index + 2] = tower && covers(tower, field.cell) ? 255 : 0
      }
      road.update(pixels)
    },
  }
}
