// SPDX-License-Identifier: AGPL-3.0-or-later
// Guion del demo interactivo (Demo.svelte). Las vistas son lugares reales de src/content/places.
import { type CameraView, orbit, shortestDelta } from '../engine/camera/math';

type Check = (now: CameraView, base: CameraView) => boolean;
export interface DemoStep {
  id: string;
  title: string;
  /** Texto con ratón y teclado, y texto en pantalla táctil. */
  mouse: string;
  touch: string;
  /** Vuelo de entrada. */
  view?: CameraView;
  /** Selector del control que se resalta. */
  target?: string;
  /** Hecho: la cámara cambió así respecto a la vista de entrada. */
  cam?: Check;
  /** «Muéstramelo»: el demo hace el gesto. */
  show?: (v: CameraView) => CameraView;
  /** Hecho: se navegó a esta ruta. */
  route?: RegExp;
  /** Hecho: cambió un control dentro de este selector. */
  input?: string;
  /** El minimapa no existe en móvil. */
  mouseOnly?: true;
}

const HOME: CameraView = { lat: 8, lon: 0, alt: 1.5e7, heading: 0, pitch: 0 };
// Umbrales: una sola pulsación de tecla ya cuenta (flecha ≈ 28° a 15 000 km, + = ÷1,6, Q/E = 15°).
export const moved =
  (deg: number): Check =>
  (n, b) =>
    Math.hypot(n.lat - b.lat, shortestDelta(b.lon, n.lon) * Math.cos((b.lat * Math.PI) / 180)) >
    deg;
export const zoomed: Check = (n, b) => n.alt < b.alt * 0.7;
export const turned: Check = (n, b) =>
  Math.abs(shortestDelta(b.heading, n.heading)) >= 12 || Math.abs(n.pitch - b.pitch) >= 8;

export const STEPS: DemoStep[] = [
  {
    id: 'hola',
    title: 'Bienvenido a Battleworld',
    view: HOME,
    mouse:
      'En unos dos minutos aprenderás a moverte por el planeta, a bajar hasta sus ciudades y a encontrar cualquier lugar. Tú marcas el ritmo: prueba cada gesto y pulsa «Siguiente». Para salir, «Salir» o la tecla Esc.',
    touch:
      'En unos dos minutos aprenderás a moverte por el planeta, a bajar hasta sus ciudades y a encontrar cualquier lugar. Tú marcas el ritmo: prueba cada gesto y toca «Siguiente». Para salir, toca «Salir».',
  },
  {
    id: 'girar',
    title: 'Gira el planeta',
    view: HOME,
    cam: moved(12),
    show: (v) => ({ ...v, lon: v.lon + 40 }),
    mouse: 'Arrastra el globo con el ratón para girarlo. Con el teclado, usa las flechas ← ↑ → ↓.',
    touch: 'Desliza un dedo sobre el globo para girarlo.',
  },
  {
    id: 'acercar',
    title: 'Acércate',
    view: { lat: 4.4, lon: 0, alt: 2.4e6, heading: 0, pitch: 0 },
    cam: zoomed,
    show: (v) => ({ ...v, alt: v.alt / 3 }),
    mouse:
      'Gira la rueda del ratón hacia delante para acercarte, o pulsa +. Un doble clic también acerca al punto que señales. Cuanto más bajas, más nombres y detalles aparecen.',
    touch:
      'Separa dos dedos sobre el globo para acercarte. Cuanto más bajas, más nombres y detalles aparecen.',
  },
  {
    id: 'ciudad',
    title: 'Baja hasta una ciudad',
    view: { lat: 4.1, lon: 0, alt: 12_000, heading: 0, pitch: 72 },
    cam: turned,
    show: (v) => orbit(v, 60, 0),
    mouse:
      'Esto es Doomstadt desde 12 km: al acercarte, las ciudades se llenan de edificios en 3D. Mira alrededor con los botones de la derecha, o arrastra con el botón derecho (o Mayús + arrastrar) para girar e inclinar la vista; con el teclado, Q y E giran y Mayús + ↑ ↓ inclinan. La tecla R vuelve a poner el norte arriba.',
    touch:
      'Esto es Doomstadt desde 12 km: al acercarte, las ciudades se llenan de edificios en 3D. Mira alrededor con los botones de la derecha: las flechas giran y «3D» cambia el ángulo. Con gestos: desliza dos dedos juntos hacia un lado para girar, o hacia arriba para inclinar.',
  },
  {
    id: 'ficha',
    title: 'Abre la ficha de un dominio',
    view: { lat: -3, lon: -4, alt: 4.5e6, heading: 0, pitch: 0 },
    route: /^\/dominios\/[^/]+\/?$/,
    mouse:
      'Cada zona de color es un dominio. Haz clic en uno, o en su nombre, y su guía se abrirá en el panel de texto mientras el globo vuela hasta él. Sin ratón: entra en «Dominios», en el menú.',
    touch:
      'Cada zona de color es un dominio. Toca uno, o su nombre, y se abrirá su guía mientras el globo vuela hasta él.',
  },
  {
    id: 'buscar',
    title: 'Busca un lugar',
    target: '#buscar',
    route: /^\/lugares\/[^/]+\/?$/,
    mouse:
      'Escribe «ciudad» en el buscador de arriba y elige una de la lista, con ↓ y Enter o con un clic. El globo te llevará volando hasta ella.',
    touch:
      'Toca el buscador de arriba, escribe «ciudad» y elige una de la lista. El globo te llevará volando hasta ella.',
  },
  {
    id: 'capas',
    title: 'Cambia lo que ves',
    target: '[aria-controls="capas"]',
    view: { lat: 1.827, lon: 54, alt: 7000, heading: 0, pitch: 70 },
    input: '#capas',
    mouse:
      'Estás sobre la ciudad del 2099. Abre «Capas» (arriba) y prueba a quitar los nombres o las fronteras, o mueve la «Hora del día». Ahí también se ajusta la calidad gráfica.',
    touch:
      'Estás sobre la ciudad del 2099. Abre el menú ☰, entra en «Capas» y prueba a quitar los nombres o las fronteras, o mueve la «Hora del día».',
  },
  {
    id: 'minimapa',
    title: 'Salta con el minimapa',
    mouseOnly: true,
    target: '.minimap',
    view: { lat: 8, lon: 20, alt: 6e6, heading: 0, pitch: 0 },
    cam: moved(15),
    mouse:
      'El recuadro de abajo a la derecha es el planeta entero, y el círculo amarillo, tu posición. Haz clic en cualquier punto del minimapa para volar allí.',
    touch: '',
  },
  {
    id: 'fin',
    title: 'Listo: el planeta es tuyo',
    view: HOME,
    target: '[aria-controls="tours"]',
    mouse:
      'Ya sabes girar, acercarte, mirar alrededor, abrir fichas y buscar. Si quieres que el globo te lleve solo, prueba «Recorridos». Este demo te espera siempre en el botón «?».',
    touch:
      'Ya sabes girar, acercarte, mirar alrededor, abrir fichas y buscar. Si quieres que el globo te lleve solo, prueba «Recorridos», en el menú ☰. Este demo te espera siempre en el botón «?».',
  },
];
