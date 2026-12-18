// SPDX-License-Identifier: AGPL-3.0-or-later
// F03: halo atmosférico, estrellas, nubes, sol y Knowhere. Shaders propios, baratos (ATM-*).
import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  CanvasTexture,
  Color,
  type DirectionalLight,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  type PerspectiveCamera,
  Points,
  PointsMaterial,
  type Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import { R } from '../camera/math';

function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const rng = mulberry;

/** Textura de nubes procedural (equirectangular, periódica en longitud). */
function cloudTexture() {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  const rand = mulberry(2015);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const y = h * (0.5 + (rand() - 0.5) * 0.85);
    const x = rand() * w;
    const r = 4 + rand() ** 3 * 38;
    const a = 0.05 + rand() * 0.16;
    for (const dx of [0, -w, w]) {
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.beginPath();
      ctx.ellipse(x + dx, y, r * 2.2, r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // un solo desenfoque al final: con filter activo en cada elipse tardaba segundos
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d') as CanvasRenderingContext2D;
  octx.filter = 'blur(6px)';
  octx.drawImage(c, 0, 0);
  const t = new CanvasTexture(out);
  t.anisotropy = 4;
  return t;
}

export class Atmosphere {
  readonly clouds: Mesh;
  /** Nubes: capa del usuario y perfil de calidad (las dos deben estar encendidas). */
  layerOn = true;
  qualityOn = true;
  private halo: Mesh;
  private stars: Points;
  private knowhere: Mesh;
  private sunSprite: Sprite;
  private haloMat: ShaderMaterial;
  private cloudMat: MeshStandardMaterial;

  constructor(
    scene: Scene,
    private sun: DirectionalLight,
  ) {
    const sunDir = sun.position.clone().normalize();
    // Halo de dispersión: esfera exterior con brillo de Fresnel teñido por el sol.
    this.haloMat = new ShaderMaterial({
      side: BackSide,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { sunDir: { value: sunDir }, camPos: { value: new Vector3() } },
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vW;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main(){ vN = normalize(normal); vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz;
          gl_Position = projectionMatrix*viewMatrix*w;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 sunDir; uniform vec3 camPos; varying vec3 vN; varying vec3 vW;
        #include <logdepthbuf_pars_fragment>
        void main(){
          #include <logdepthbuf_fragment>
          vec3 v = normalize(vW - camPos);
          float rim = pow(1.0 - abs(dot(v, vN)), 2.2);
          float day = smoothstep(-0.25, 0.45, dot(vN, sunDir));
          vec3 col = mix(vec3(0.20,0.45,1.0), vec3(1.0,0.55,0.30), smoothstep(0.35,0.0,abs(dot(vN,sunDir)))*0.6);
          gl_FragColor = vec4(col * rim * (0.15 + 1.4*day), rim);
        }`,
    });
    this.halo = new Mesh(new SphereGeometry(R * 1.045, 96, 48), this.haloMat);

    this.cloudMat = new MeshStandardMaterial({
      // gris: con el sol a 3,2 queda en ~1 lineal; blanco puro se mezclaba en HDR y velaba el planeta
      color: new Color(0.32, 0.32, 0.32),
      alphaMap: cloudTexture(),
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      roughness: 1,
    });
    this.clouds = new Mesh(new SphereGeometry(R + 12_000, 128, 64), this.cloudMat);
    this.clouds.rotation.x = Math.PI / 2; // la esfera de three tiene el eje en Y; el planeta en Z

    // Estrellas fijas (no se mueven con la cámara: posiciones en una esfera muy lejana).
    const rand = mulberry(7);
    const pos: number[] = [];
    const col: number[] = [];
    for (let i = 0; i < 6000; i++) {
      const u = rand() * 2 - 1;
      const th = rand() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      pos.push(s * Math.cos(th) * 4e8, s * Math.sin(th) * 4e8, u * 4e8);
      const b = 0.4 + rand() * 0.6;
      const tint = new Color().setHSL(0.55 + rand() * 0.15, 0.3, b);
      col.push(tint.r, tint.g, tint.b);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    this.stars = new Points(
      g,
      new PointsMaterial({
        size: 1.6,
        sizeAttenuation: false,
        vertexColors: true,
        depthWrite: false,
      }),
    );

    // Sol: disco brillante sin rasgos (dominio "sol", C-012).
    const sc = document.createElement('canvas');
    sc.width = sc.height = 128;
    const sx = sc.getContext('2d') as CanvasRenderingContext2D;
    const grad = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,240,1)');
    grad.addColorStop(0.18, 'rgba(255,230,160,1)');
    grad.addColorStop(0.4, 'rgba(255,170,60,0.35)');
    grad.addColorStop(1, 'rgba(255,120,0,0)');
    sx.fillStyle = grad;
    sx.fillRect(0, 0, 128, 128);
    this.sunSprite = new Sprite(
      new SpriteMaterial({
        map: new CanvasTexture(sc),
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.sunSprite.position.copy(sunDir).multiplyScalar(3e8);
    this.sunSprite.scale.setScalar(2.4e7);

    // Knowhere: luna rocosa irregular, diseño abstracto (C-012). Ruido sobre un icosaedro.
    const kg = new IcosahedronGeometry(1, 5);
    const p = kg.attributes.position as Float32BufferAttribute;
    const kr = mulberry(57);
    const bumps = Array.from({ length: 24 }, () =>
      new Vector3(kr() - 0.5, kr() - 0.5, kr() - 0.5).normalize(),
    );
    const v = new Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      let d = 1;
      for (const [k, b] of bumps.entries())
        d += (k % 2 ? -0.09 : 0.07) * Math.max(0, v.dot(b)) ** 8;
      v.multiplyScalar(d * (1 + 0.25 * v.x * v.x));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    kg.computeVertexNormals();
    this.knowhere = new Mesh(
      kg,
      new MeshStandardMaterial({ color: 0x8a8378, roughness: 0.95, flatShading: true }),
    );
    this.knowhere.scale.setScalar(R * 0.12);
    this.knowhere.name = 'knowhere';

    scene.add(this.stars, this.halo, this.clouds, this.sunSprite, this.knowhere);
  }

  update(camera: PerspectiveCamera, alt: number, t: number) {
    (this.haloMat.uniforms.camPos as { value: Vector3 }).value.copy(camera.position);
    this.clouds.rotation.y = t * 0.0015;
    // Nubes: se desvanecen al bajar (ATM-012) para no tapar las ciudades.
    this.cloudMat.opacity = 0.6 * Math.min(1, Math.max(0, (alt - 40_000) / 400_000));
    // la capa del usuario y la calidad automática no se pisan; a opacidad 0 no se dibuja
    this.clouds.visible = this.layerOn && this.qualityOn && this.cloudMat.opacity > 0.005;
    // Knowhere orbita despacio a ~4 radios.
    const a = t * 0.01 + 1.2;
    this.knowhere.position.set(Math.cos(a) * R * 4.2, Math.sin(a) * R * 4.2, R * 1.1);
    this.knowhere.rotation.set(t * 0.02, t * 0.013, 0);
    this.stars.position.copy(camera.position);
    // el sol se mueve con el ciclo de día y noche (ATM-012)
    const dir = (this.haloMat.uniforms.sunDir as { value: Vector3 }).value;
    dir.copy(this.sun.position).normalize();
    this.sunSprite.position.copy(dir).multiplyScalar(3e8);
  }
}
