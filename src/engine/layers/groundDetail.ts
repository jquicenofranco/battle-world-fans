// SPDX-License-Identifier: AGPL-3.0-or-later
// MUN-011: detalle de suelo por bioma a pocos km de la cámara, para que el relieve no se vea
// borroso al acercarse. Ruido procedural en el shader del relieve (sin texturas que descargar, salvo la del suelo gamma de Greenland):
// hierba en lo verde, ondas de arena en lo arenoso, roca en lo demás. Se apaga por encima de ~9 km.
import {
  type Material,
  type Object3D,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
} from 'three';
import { ecef } from './life';

// VID-022: desaturación local de Deadlands (centro y radio de src/data/layout.json), visible a cualquier altura.
const DEAD = ecef(-61, -22)
  .map((v) => (v / Math.hypot(...ecef(-61, -22))).toFixed(5))
  .join(', ');
const cosDeg = (d: number) => Math.cos((d * Math.PI) / 180).toFixed(5);

// MUN-011/H2: suelo gamma de Greenland con textura tileable (Higgsfield, piloto H2), en un plano
// tangente al centro del dominio. Se descarga la primera vez que se carga una tesela.
const GN = new Vector3(...ecef(64, -50)).normalize();
const GE = new Vector3(0, 0, 1).cross(GN).normalize();
const GU = GN.clone().cross(GE);
const v3 = (a: Vector3) =>
  `vec3(${a
    .toArray()
    .map((x) => x.toFixed(5))
    .join(', ')})`;
const gamma = { bwGamma: { value: null as Texture | null }, bwGammaOn: { value: 0 } };
function loadGamma() {
  if (gamma.bwGamma.value) return;
  gamma.bwGamma.value = new TextureLoader().load(
    `${import.meta.env.BASE_URL}textures/suelo-gamma.webp`,
    () => {
      gamma.bwGammaOn.value = 1;
    },
  );
  gamma.bwGamma.value.wrapS = gamma.bwGamma.value.wrapT = RepeatWrapping;
  gamma.bwGamma.value.colorSpace = SRGBColorSpace;
}

const NOISE = /* glsl */ `
varying vec3 vDetail;
uniform sampler2D bwGamma;
uniform float bwGammaOn;
float bwHash(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float bwNoise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(bwHash(i), bwHash(i+vec3(1,0,0)), f.x), mix(bwHash(i+vec3(0,1,0)), bwHash(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(bwHash(i+vec3(0,0,1)), bwHash(i+vec3(1,0,1)), f.x), mix(bwHash(i+vec3(0,1,1)), bwHash(i+vec3(1,1,1)), f.x), f.y), f.z);
}
`;

const APPLY = /* glsl */ `
{
  float bwG = bwGammaOn * smoothstep(${cosDeg(12)}, ${cosDeg(8)}, dot(normalize(vDetail), ${v3(GN)}))
    * smoothstep(30000.0, 4000.0, length(cameraPosition - vDetail));
  if (bwG > 0.0) {
    vec2 uv = vec2(dot(vDetail, ${v3(GE)}), dot(vDetail, ${v3(GU)})) / 2500.0;
    diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(bwGamma, uv).rgb * 1.2, 0.8 * bwG);
  }
}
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
    Object.assign(shader.uniforms, gamma);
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
  loadGamma();
  scene.traverse((o) => {
    const mat = (o as Object3D & { material?: Material | Material[] }).material;
    if (!mat) return;
    for (const m of Array.isArray(mat) ? mat : [mat]) patch(m);
  });
}
