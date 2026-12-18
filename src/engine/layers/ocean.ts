// SPDX-License-Identifier: AGPL-3.0-or-later
// ATM-020: océano a nivel del mar. Una esfera transparente que el relieve emergido tapa por
// profundidad: olas animadas en el shader, reflejo del sol y fresnel. GLSL (WebGL, ADR 0006).
// shortcut: sin espuma costera ni color por profundidad (no hay máscara de costa en runtime); añadirlos con MUN-004.
import {
  type DirectionalLight,
  Mesh,
  type PerspectiveCamera,
  type Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { R } from '../camera/math';
import { LOGDEPTH_F, LOGDEPTH_V } from './life';

export class Ocean {
  readonly mesh: Mesh;
  private mat: ShaderMaterial;

  constructor(scene: Scene, sun: DirectionalLight) {
    this.mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        time: { value: 0 },
        sunDir: { value: sun.position },
        camPos: { value: new Vector3() },
      },
      vertexShader: `${LOGDEPTH_V}
        varying vec3 vW;
        void main(){
          vec4 w = modelMatrix*vec4(position,1.);
          vW = w.xyz;
          gl_Position = projectionMatrix*viewMatrix*w;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `${LOGDEPTH_F}
        uniform float time; uniform vec3 sunDir; uniform vec3 camPos; varying vec3 vW;
        void main(){
          #include <logdepthbuf_fragment>
          vec3 n = normalize(vW);
          vec3 v = normalize(camPos - vW);
          vec3 l = normalize(sunDir);
          float dist = length(camPos - vW);
          // olas: suma de senos en el plano tangente, más suaves con la distancia
          vec3 e = normalize(cross(vec3(0.,0.,1.), n) + 1e-6);
          vec3 nn = cross(n, e);
          vec2 p = vec2(dot(vW, e), dot(vW, nn));
          float amp = 0.06 * smoothstep(400000., 3000., dist) + 0.012;
          vec2 g = vec2(0.);
          g += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6))*0.004 + time*0.9);
          g += vec2(-0.5, 0.86) * cos(dot(p, vec2(-0.5, 0.86))*0.011 + time*1.6)*0.5;
          g += vec2(0.2, -0.98) * cos(dot(p, vec2(0.2, -0.98))*0.00031 + time*0.25)*1.4;
          vec3 wn = normalize(n + (e*g.x + nn*g.y)*amp);
          float day = smoothstep(-0.12, 0.25, dot(n, l));
          float fr = pow(1. - max(dot(wn, v), 0.), 4.);
          float spec = pow(max(dot(reflect(-l, wn), v), 0.), 180.) * 3. + pow(max(dot(reflect(-l, n), v), 0.), 24.) * 0.06;
          vec3 deep = vec3(0.004, 0.025, 0.07);
          vec3 sky = vec3(0.25, 0.45, 0.8);
          vec3 col = mix(deep, sky, fr) * (0.15 + 0.85*day) + vec3(1., 0.92, 0.8) * spec * day;
          float a = clamp(0.22 + 0.55*fr + spec*day, 0., 0.95);
          gl_FragColor = vec4(col, a);
        }`,
    });
    // 512 segmentos: la cuerda se hunde < 120 m bajo la esfera ideal
    this.mesh = new Mesh(new SphereGeometry(R - 20, 512, 256), this.mat);
    this.mesh.name = 'oceano';
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
  }

  update(camera: PerspectiveCamera, t: number) {
    const u = this.mat.uniforms as Record<string, { value: unknown }>;
    (u.time as { value: number }).value = t;
    (u.camPos as { value: Vector3 }).value.copy(camera.position);
  }
}
