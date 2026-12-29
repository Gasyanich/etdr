precision highp float;
attribute vec3 position, normal;
attribute vec4 world0, world1, world2, world3, tint;
uniform mat4 viewProjection;
uniform sampler2D road;
uniform float selection[4], grid[3], time;
varying vec3 point, face, edge, halfSize;
varying vec4 color;

bool blocked(vec2 center) {
  vec2 uv = center / (grid[2] * vec2(grid[0], grid[1])) + 0.5;
  return texture2D(road, uv).a > 0.1 ||
    (selection[2] != 0.0 && distance(center, vec2(selection[0], selection[1])) < 0.5);
}

void main() {
  mat4 model = mat4(world0, world1, world2, world3);
  halfSize = 0.5 * vec3(length(world0.xyz), length(world1.xyz), length(world2.xyz));
  point = (model * vec4(position, 1.0)).xyz;
  face = normalize(mat3(model) * normal);
  edge = position * halfSize * 2.0;
  color = tint;
  float phase = world3.x * 0.6 + world3.z * 0.34;
  if (tint.a == 7.0) {
    point.y += 0.6 * sin(7.5 * time + phase) + position.y * sin(time * 11.0 + phase);
    point.x += 0.25 * sin(4.0 * time + phase) * (point.y - 9.0);
    color.a = 1.0;
  } else if (tint.a >= 4.0) {
    vec2 center = floor(world3.xz / grid[2] + 0.5) * grid[2];
    if (blocked(center)) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    // Вагонетка останавливается у занятой части пути. Фаза общая для всех её деталей.
    if (tint.a >= 8.0) {
      float t = sin(0.59 * time + center.x * 0.16 + center.y * 0.11);
      if (!blocked(center + vec2(sign(t) * grid[2], 0.0))) {
        float shift = grid[2] * t * (1.5 - 0.5*t*t);
        point.x += shift;
        point.y += 0.12 * abs(sin(shift * 1.57));
      }
    }
    if (tint.a == 6.0) point.x += (0.09 * point.y) * sin(1.7 * time + phase);
    if (selection[3] > 0.0) {
      float dist = distance(center, vec2(selection[0], selection[1]));
      float soften = 1.0 - smoothstep(selection[3] - grid[2], selection[3] + grid[2], dist);
      point.y *= 1.0 - 0.26 * soften;
      color.rgb *= 1.0 - 0.30 * soften;
    }
    color.a = (tint.a == 5.0 || tint.a == 9.0) ? 1.0 : 0.0;
  }
  if (color.a == 1.0) color.rgb *= 0.94 + 0.14 * sin(2.2 * time + phase);
  gl_Position = viewProjection * vec4(point, 1.0);
}
