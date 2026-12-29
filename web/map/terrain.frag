precision highp float;
varying vec3 point, face, edge, halfSize;
varying vec4 color;
uniform float selection[4];
uniform float grid[3];
uniform sampler2D road;
uniform vec3 eye;
uniform float time;

float noiseAt(vec2 p) {
  vec3 q = fract(vec3(floor(p).xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float softNoise(vec2 p) {
  vec2 f = smoothstep(vec2(0.0), vec2(1.0), fract(p));
  return mix(mix(noiseAt(p), noiseAt(p + vec2(1,0)), f.x),
             mix(noiseAt(p + vec2(0,1)), noiseAt(p + 1.0), f.x), f.y);
}

void main() {
  vec3 rgb = color.rgb;
  float light = 0.61 + 0.44 * face.y + 0.17 * face.x;
  vec2 bevel = halfSize.xz - abs(edge.xz);
  float rim = min(bevel.x, bevel.y);
  if (color.a == 1.0) {
    light = 1.0 + face.y * 0.22 + face.x * 0.25;
    rgb += 0.10 * max(0.0, edge.y / halfSize.y);
  } else if (color.a == 2.0 && face.y > 0.9) {
    // Кромка, сколы и небольшие перепады цвета на отдельных плитах.
    vec2 uv = point.xz / grid[2] + 0.5;
    vec2 p = fract(uv);
    vec2 lines = min(p, 1.0 - p);
    float seam = min(lines.x, lines.y);
    float variation = noiseAt(uv) - 0.5;
    float grain = noiseAt(uv * 6.0);
    float moss = softNoise(uv * 0.52) * 0.72 + softNoise(uv * 2.0) * 0.28;
    float damp = smoothstep(0.4, 0.78, moss + 0.14 * grain);
    rgb = mix(rgb, vec3(0.20, 0.285, 0.176), damp);
    light += 0.13 * variation + 0.1 * (grain - 0.5) + 0.36 * (moss - 0.55);
    light -= (selection[3] > 0.0 ? 0.54 : 0.06) * (1.0 - smoothstep(0.0, 0.078, seam));
    light += 0.18 * smoothstep(0.73, 0.95, grain) * damp;
    rgb += vec3(0.0, 0.086, 0.074) * (1.0 - smoothstep(18.0, 44.0, abs(point.x)));
    light -= 0.3 * smoothstep(50.0, 88.0, abs(point.z));
    light -= 0.18 * smoothstep(133.0, 170.0, abs(point.x));
  } else if (color.a == 3.0 && face.y > 0.9) {
    // У плитки остаётся читаемый шов даже при максимальном отдалении.
    float corner = bevel.x + bevel.y;
    float grain = noiseAt(point.xz * 1.1);
    float cut = min(rim, (corner - 0.95) * 0.707) - grain * 0.52;
    float polish = smoothstep(0.0, 0.72, cut);
    light += 0.18 * (noiseAt(point.xz / grid[2] + 0.5) - 0.5);
    light += 0.16 * (grain - 0.5) + 0.018 * edge.z - 0.18 * smoothstep(0.6, 0.85, softNoise(point.xz * 0.25));
    rgb = mix(vec3(0.31, 0.26, 0.21), rgb, smoothstep(-0.38, 0.0, cut));
    light += (0.14 * sign(edge.z - edge.x) - 0.09) * (1.0 - polish);
  } else {
    light += 0.07 * clamp(edge.y / 5.0, -1.0, 1.0);
    light -= 0.22 * smoothstep(161.0, 212.0, abs(point.x));
    light += 0.22 * (1.0 - smoothstep(0.0, 0.45, rim)) * max(0.0, face.y);
  }
  // Свет сквозь проломы свода медленно проходит по уступам.
  if (color.a != 1.0) {
    vec2 projected = vec2(point.x + 0.41 * point.z, point.z);
    float shadow = softNoise(projected * vec2(0.052, 0.019) + time * 0.022);
    light *= 0.70 + 0.42 * shadow;
    rgb += vec3(0.42, 0.16, 0.014) * (1.0 - smoothstep(0.0, 48.0, distance(point.xz, vec2(-173, -32))));
    rgb += vec3(0.016, 0.20, 0.11) * (1.0 - smoothstep(0.0, 35.0, distance(point.xz, vec2(172, 16))));
  }
  rgb *= light;
  float depth = smoothstep(0.0, 55.0, -point.y);
  rgb = mix(rgb, vec3(0.018, 0.09, 0.105), depth * 0.6);
  rgb *= 1.0 - 0.64 * smoothstep(85.0, 139.0, abs(point.z));

  vec3 accent = selection[2] < 0.0 ? vec3(1.0, 0.22, 0.35) : vec3(0.38, 0.98, 1.0);
  vec2 size = vec2(grid[0], grid[1]);
  vec2 coord = point.xz / grid[2] + size * 0.5;
  if (point.y > -0.05 && point.y < 0.6 && all(greaterThan(coord, vec2(0.0))) && all(lessThan(coord, size))) {
    vec4 fields = texture2D(road, coord / size);
    vec2 local = fract(coord) - 0.5;
    if (fields.a > 0.1) {
      float r = length(local);
      rgb *= 0.26 + 0.74 * smoothstep(0.27, 0.53, r);
      if (fields.a > 0.5) {
        vec3 glow = fields.a > 0.9 ? vec3(1.0, 0.73, 0.15) : vec3(0.2, 0.93, 1.0);
        rgb += glow * (1.0 - smoothstep(0.0, 0.09, abs(r - 0.41)));
      }
    }
    if (fields.r > 0.75) {
      float ripple = sin(point.z * 1.8 - time * 2.4 + sin(point.x * 0.8 + 1.6 * time) + 0.35 * sin(point.x * 2.0));
      rgb = vec3(0.04, 0.49, 0.99) + 0.36 * smoothstep(0.72, 1.0, ripple);
      rgb *= 0.8 + 0.2 * light;
      if (fields.r > 0.92) {
        float arc = abs(fract((point.x + point.z) * 0.22 + 0.19 * ripple + time) - 0.5);
        rgb = mix(vec3(0.38, 0.18, 0.87), vec3(0.94, 0.92, 1.0), 1.0 - smoothstep(0.025, 0.145, arc));
      }
    } else if (fields.r > 0.25) {
      vec2 uv = mat2(0.16, 0.07, -0.07, 0.16) * point.xz;
      uv.x += 0.47 * abs(fract(uv.y * 1.22) - 0.5);
      uv.y += 0.65 * abs(fract(uv.x * 1.37) - 0.5);
      vec2 seam = abs(fract(uv) - 0.5);
      float crack = smoothstep(0.43, 0.49, max(seam.x, seam.y));
      vec3 frost = mix(vec3(0.32, 0.75, 1.0), vec3(0.6, 0.95, 1.0), fract(uv.x));
      rgb = mix(frost, vec3(0.95, 1.0, 1.0), crack) * light;
      rgb -= 0.16 * smoothstep(0.44, 0.5, max(abs(local.x), abs(local.y)));
    } else if (fields.r > 0.1) {
      float oil = softNoise(point.xz * 0.48 + 0.18 * time);
      rgb = mix(vec3(0.108, 0.066, 0.12), vec3(0.85, 0.53, 0.18),
        smoothstep(0.64, 0.84, oil) + 0.45 * smoothstep(0.38, 0.5, max(abs(local.x), abs(local.y))));
    }
    if (fields.g > 0.5) {
      float heat = 0.4 + 0.32 * sin(point.x * 1.1 + sin(point.z * 1.7 + 2.8 * time)) + 0.24 * sin(point.z * 2.2);
      rgb = fields.g > 0.85 ? mix(vec3(0.79, 0.036, 0.012), vec3(1.0, 0.93, 0.17), heat * heat)
                          : mix(vec3(0.79, 0.21, 0.09), vec3(1.0, 0.59, 0.18), heat * heat) * light;
    }
    if (fields.b > 0.5) {
      float dotSize = abs(local.x) + abs(local.y);
      float aa = min(0.06, 0.5 * fwidth(dotSize));
      rgb = mix(rgb, vec3(0.1, 0.12, 0.28), 1.0 - smoothstep(0.24 - aa, 0.24 + aa, dotSize));
      rgb = mix(rgb, accent, 1.0 - smoothstep(0.17 - aa, 0.17 + aa, dotSize));
    }
  }
  if (selection[2] != 0.0) {
    // На дне разлома и на стенах рамка проецируется в плоскость сетки.
    vec2 hit = eye.xz + (point.xz - eye.xz) * eye.y / (eye.y - point.y);
    vec2 delta = abs(hit - vec2(selection[0], selection[1]));
    float d = max(delta.x, delta.y);
    float line = clamp(1.7 * fwidth(d), 0.22, 1.35);
    if (selection[3] > 0.0) {
      float dist = length(delta) - selection[3];
      float stroke = max(0.12, fwidth(dist));
      if (dist < 0.0) rgb = mix(rgb, accent, 0.12);
      rgb = mix(rgb, accent, 1.0 - smoothstep(stroke * 0.5, stroke * 1.6, abs(dist)));
    }
    float halfCell = grid[2] * 0.5;
    if (d < halfCell) rgb = mix(rgb, accent, d > halfCell - line ? 1.0 : 0.23);
  }
  gl_FragColor = vec4(rgb, 1.0);
}
