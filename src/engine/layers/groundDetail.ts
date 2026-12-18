// SPDX-License-Identifier: AGPL-3.0-or-later

// MUN-011: detalle de suelo por bioma a pocos km de la cámara, para que el relieve no se vea
// borroso al acercarse. Ruido procedural en el shader del relieve (más los suelos tileables de 5 dominios, ver SUELOS):
// hierba en lo verde, ondas de arena en lo arenoso, roca en lo demás. Se apaga por encima de ~9 km.
import {
  LinearMipmapLinearFilter,
  type Material,
  type Object3D,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
} from 'three';
import { href } from '../../lib/site';
import { R } from '../camera/math';
import { ecef } from './life';

// VID-022: desaturación local de Deadlands (centro y radio de src/data/layout.json), visible a cualquier altura.
const DEAD = ecef(-61, -22)
  .map((v) => (v / Math.hypot(...ecef(-61, -22))).toFixed(5))
  .join(', ');
const cosDeg = (d: number) => Math.cos((d * Math.PI) / 180).toFixed(5);

// MUN-011/H2: suelos tileables de Higgsfield por dominio (centro y radio de src/data/layout.json), en
// un plano tangente al centro. Cada textura se descarga al acercarse a su dominio (loadSuelos).
const SUELOS = [
  { file: 'gamma', lat: 64, lon: -50, r: 10 }, // Greenland
  { file: 'perfection', lat: -60, lon: 42, r: 9 },
  { file: 'colmena', lat: -64, lon: -62, r: 8 }, // New Xandar
  { file: 'ceniza', lat: -61, lon: -22, r: 11 }, // Deadlands
  { file: 'cristal', lat: -38, lon: -6, r: 4 }, // Subterranea, sobre sus grutas
].map((d, i) => {
  const n = new Vector3(...ecef(d.lat, d.lon)).normalize();
  const e = new Vector3(0, 0, 1).cross(n).normalize();
  return { ...d, i, n, e, u: n.clone().cross(e) };
});
const v3 = (a: Vector3) =>
  `vec3(${a
    .toArray()
    .map((x) => x.toFixed(5))
    .join(', ')})`;
const uniforms: Record<string, { value: Texture | number | null }> = {};
for (const d of SUELOS) {
  uniforms[`bwSuelo${d.i}`] = { value: null };
  uniforms[`bwSueloOn${d.i}`] = { value: 0 };
}
/** Bajo demanda: el shader solo las usa cerca del suelo y dentro de su dominio (−337 KB al arrancar).
 *  Se llama cada frame (sale en la primera comparación casi siempre). */
export function loadSuelos(cam: Vector3) {
  const len = cam.length();
  if (len - R > 60_000) return;
  for (const d of SUELOS) {
    const slot = uniforms[`bwSuelo${d.i}`];
    if (!slot || slot.value) continue;
    if (cam.dot(d.n) / len < Math.cos(((d.r + 2) * Math.PI) / 180)) continue; // lejos del dominio
    const t = new TextureLoader().load(href(`/textures/suelo-${d.file}.webp`), () => {
      const on = uniforms[`bwSueloOn${d.i}`];
      if (on) on.value = 1;
    });
    t.wrapS = t.wrapT = RepeatWrapping;
    t.colorSpace = SRGBColorSpace;
    slot.value = t;
  }
}
const SUELO_GLSL = SUELOS.map(
  (d) => `{
  float bwG = bwSueloOn${d.i} * smoothstep(${cosDeg(d.r + 1)}, ${cosDeg(Math.max(d.r - 3, 0.5))}, dot(normalize(vDetail), ${v3(d.n)}))
    * smoothstep(30000.0, 4000.0, length(cameraPosition - vDetail));
  if (bwG > 0.0) {
    vec2 uv = vec2(dot(vDetail, ${v3(d.e)}), dot(vDetail, ${v3(d.u)})) / 2500.0;
    diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(bwSuelo${d.i}, uv).rgb * 1.2, 0.8 * bwG);
  }
}`,
).join('\n');

const NOISE = /* glsl */ `
varying vec3 vDetail;
${SUELOS.map((d) => `uniform sampler2D bwSuelo${d.i};\nuniform float bwSueloOn${d.i};`).join('\n')}
float bwHash(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float bwNoise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(bwHash(i), bwHash(i+vec3(1,0,0)), f.x), mix(bwHash(i+vec3(0,1,0)), bwHash(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(bwHash(i+vec3(0,0,1)), bwHash(i+vec3(1,0,1)), f.x), mix(bwHash(i+vec3(0,1,1)), bwHash(i+vec3(1,1,1)), f.x), f.y), f.z);
}
`;

const APPLY = /* glsl */ `
${SUELO_GLSL}
{
  float bwDead = smoothstep(${cosDeg(13)}, ${cosDeg(7)}, dot(normalize(vDetail), vec3(${DEAD})));
  float bwL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  diffuseColor.rgb = mix(diffuseColor.rgb, bwL * vec3(0.94, 1.02, 0.96), bwDead * 0.75);
}
{
  float bwK = smoothstep(9000.0, 1500.0, length(cameraPosition - vDetail));
  if (bwK > 0.0) {
    vec3 c = diffuseColor.rgb;
    float n1 = bwNoise(vDetail / 55.0);
    float n2 = bwNoise(vDetail / 13.0);
    float green = clamp((c.g - max(c.r, c.b)) * 6.0, 0.0, 1.0);
    float sand = clamp((c.r - c.b) * 4.0 - green, 0.0, 1.0);
    float ripple = sin(vDetail.x / 9.0 + vDetail.y / 23.0 + n1 * 6.0) * 0.5 + 0.5;
    float rock = n1 * 0.6 + n2 * 0.4;
    float d = mix(mix(rock, n2, green), ripple * 0.7 + n2 * 0.3, sand) - 0.5;
    diffuseColor.rgb *= 1.0 + d * 0.45 * bwK;
  }
}
`;

const DONE = Symbol('bw-detail');

function patch(m: Material) {
  const tagged = m as Material & { [DONE]?: true };
  if (tagged[DONE]) return;
  tagged[DONE] = true;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    prev.call(m, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `varying vec3 vDetail;\n${shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n  vDetail = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    )}`;
    shader.fragmentShader = `${NOISE}\n${shader.fragmentShader.replace(
      '#include <alphamap_fragment>',
      `${APPLY}\n#include <alphamap_fragment>`,
    )}`;
  };
  const prevKey = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${prevKey()}|bw-detail`;
  m.needsUpdate = true;
}

/** Aplica el detalle a las mallas de una tesela recién cargada. */
export function addGroundDetail(scene: Object3D) {
  scene.traverse((o) => {
    const mat = (o as Object3D & { material?: Material | Material[] }).material;
    if (!mat) return;
    for (const m of Array.isArray(mat) ? mat : [mat]) {
      patch(m);
      // En vistas rasantes la imagen se encoge en un solo eje: sin mipmaps las calles de las
      // ciudades parpadean al moverse. +33 % de memoria por textura (256 px).
      const map = (m as Material & { map?: Texture | null }).map;
      if (map && !map.generateMipmaps) {
        map.generateMipmaps = true;
        map.minFilter = LinearMipmapLinearFilter;
        map.anisotropy = 4;
        map.needsUpdate = true;
      }
    }
  });
}
