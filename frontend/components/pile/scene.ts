import {
  BoxGeometry,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  Vector3,
  Vector4,
  WebGLRenderer,
  type Texture,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { answerPage, cardFaces, pilePage, PAGE_H, PAGE_W } from "./paper";
import {
  camera as cameraAt,
  clamp,
  MARK,
  mix,
  ramp,
  SHEETS,
  sheetsLeft,
  shots,
} from "./timeline";

const GROUND = 0x0b0a09;
const MARKER = new Color(0xffe02e);
const THICK = 0.0048; // Heavier than real paper so 412 edges stay visible.
const OPEN_GAP = 0.043;

// Stable noise: the pile must look the same on every visit and every rewind.
const noise = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

export type Pile = {
  draw(p: number, pointer: { x: number; y: number }): void;
  resize(tall?: boolean): void;
  quality(scale: number): void;
  dispose(): void;
};

export function createPile(canvas: HTMLCanvasElement, phone: boolean): Pile {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  // A software renderer takes seconds per frame and freezes the whole page.
  // Throwing here makes the film fall back to stills.
  const gl = renderer.getContext();
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) {
    renderer.dispose();
    throw new Error("No hardware GPU");
  }
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  scene.background = new Color(GROUND);
  scene.fog = new Fog(GROUND, 9, 34);
  const view = new PerspectiveCamera(36, 1, 0.05, 60);

  const key = new DirectionalLight(0xfff5e8, 3.1);
  key.position.set(-3.6, 6.2, 3.4);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  Object.assign(key.shadow.camera, {
    left: -4,
    right: 4,
    top: 4,
    bottom: -4,
    far: 16,
  });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.01;
  key.shadow.radius = 5;
  const rim = new DirectionalLight(0xffe2bd, 0.55);
  rim.position.set(4, 2.4, -4.5);
  const lamp = new PointLight(0xfff0d8, 0, 14, 1.4);
  // A reading light over the answer. It is what the dive heads towards.
  const goal = new PointLight(0xfff3df, 0, 7, 1.3);
  goal.position.set(0, 2.6, 0.3);
  const sky = new HemisphereLight(0xfff6e8, 0x2a221a, 0.42);
  scene.add(key, rim, lamp, goal, sky);

  const desk = new Mesh(
    new PlaneGeometry(70, 70),
    new MeshStandardMaterial({ color: 0x161513, roughness: 0.82 }),
  );
  desk.rotation.x = -Math.PI / 2;
  desk.position.y = -0.004;
  desk.receiveShadow = true;
  scene.add(desk);

  // --- The pile: one draw call per face group for 411 sheets ---
  const textures: Texture[] = [];
  const keep = <T extends Texture>(t: T) => (textures.push(t), t);
  const bend = { value: 0 };
  const dropped = { value: 0 };
  const curl = (m: MeshStandardMaterial) => {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uBend = bend;
      shader.uniforms.uDropped = dropped;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform float uBend;\nuniform float uDropped;",
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float side = fract((float(gl_InstanceID) + uDropped) * .618) - .5;
          transformed.y += uBend * side * (transformed.x * transformed.x + transformed.z * .35);`,
        );
    };
    return m;
  };
  const print = curl(
    new MeshStandardMaterial({ map: keep(pilePage()), roughness: 0.92 }),
  );
  const edge = curl(
    new MeshStandardMaterial({ color: 0xf1eadb, roughness: 0.95 }),
  );
  const pile = new InstancedMesh(
    new BoxGeometry(PAGE_W, THICK * 0.86, PAGE_H, 10, 1, 1),
    [edge, edge, print, edge, edge, edge],
    SHEETS - 1,
  );
  pile.frustumCulled = false;
  pile.castShadow = pile.receiveShadow = true;
  scene.add(pile);

  // --- The answer: the bottom sheet, which never leaves the desk ---
  const page = answerPage(phone ? 1536 : 2048);
  keep(page.map);
  const mark = { value: 0 };
  const runs = { value: Array.from({ length: 3 }, () => new Vector4()) };
  page.runs
    .slice(0, 3)
    .forEach((r, i) => runs.value[i].set(r.x0, r.x1, r.y0, r.y1));
  const lines = Math.min(3, page.runs.length);
  const face = new MeshStandardMaterial({ map: page.map, roughness: 0.9 });
  face.onBeforeCompile = (shader) => {
    shader.uniforms.uMark = mark;
    shader.uniforms.uRuns = runs;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float uMark;\nuniform vec4 uRuns[3];",
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        vec2 at = vec2(vMapUv.x, 1. - vMapUv.y);
        for (int i = 0; i < ${lines}; i++) {
          vec4 r = uRuns[i];
          float reach = mix(r.x, r.y, clamp(uMark * ${lines}. - float(i), 0., 1.));
          float wobble = .0011 * sin(at.x * 61. + float(i) * 9.) + .0005 * sin(at.x * 213.);
          float ink = step(.001, reach - r.x) * step(r.x, at.x + wobble) * step(at.x, reach + wobble * 2.)
            * smoothstep(0., .0012, at.y - r.z - wobble) * smoothstep(0., .0012, r.w - at.y + wobble);
          // Ink multiplies with the paper, so the print stays readable.
          float streak = .93 + .07 * sin(at.y * 1900. + sin(at.x * 40.));
          diffuseColor.rgb *= mix(vec3(1.), vec3(1., .82, .03) * streak, ink);
        }`,
      );
  };
  const answer = new Mesh(
    new BoxGeometry(PAGE_W, THICK, PAGE_H),
    [0, 1, 2, 3, 4, 5].map((i) =>
      i === 2
        ? face
        : new MeshStandardMaterial({ color: 0xf1eadb, roughness: 0.95 }),
    ),
  );
  answer.receiveShadow = answer.castShadow = true;
  scene.add(answer);

  const spot = (run: number, along: number) => {
    const r = page.runs[run];
    return {
      x: (mix(r.x0, r.x1, along) - 0.5) * PAGE_W,
      z: ((r.y0 + r.y1) / 2 - 0.5) * PAGE_H,
    };
  };
  const middle = { x: 0, z: (spot(0, 0).z + spot(lines - 1, 0).z) / 2 };
  let path = shots(phone, middle);

  // --- The highlighter. Its origin is the nib. ---
  const pen = new Group();
  const black = new MeshStandardMaterial({ color: 0x191817, roughness: 0.42 });
  const yellow = new MeshStandardMaterial({ color: MARKER, roughness: 0.55 });
  const part = (
    w: number,
    h: number,
    d: number,
    r: number,
    y: number,
    m: MeshStandardMaterial,
  ) => {
    const mesh = new Mesh(new RoundedBoxGeometry(w, h, d, 4, r), m);
    mesh.position.y = y;
    mesh.castShadow = true;
    pen.add(mesh);
  };
  part(0.055, 0.12, 0.1, 0.012, 0.06, yellow);
  part(0.13, 0.13, 0.17, 0.03, 0.165, black);
  part(0.2, 1.0, 0.27, 0.06, 0.71, yellow);
  part(0.205, 0.2, 0.275, 0.06, 1.24, black);
  pen.scale.setScalar(0.82);
  scene.add(pen);
  const penShots = [
    // at, x, y, z, tilt x, tilt z, turn y
    [0.6, -1.72, 0.09, 0.35, Math.PI / 2, 0, 0.35],
    [0.65, 0, 0, 0, 1.05, -0.45, 0],
    [0.73, 0, 0, 0, 1.05, -0.45, 0],
    [0.79, 1.5, 0.09, -0.95, Math.PI / 2, 0, -0.22],
  ];

  // --- The study card, lifted from the marked line ---
  const [front, back] = cardFaces().map(keep);
  const card = new Group();
  const stock = new MeshStandardMaterial({ color: 0xf1eadb, roughness: 0.9 });
  const body = new Mesh(new RoundedBoxGeometry(1.6, 1, 0.022, 3, 0.01), stock);
  body.castShadow = true;
  const side = (map: Texture, z: number) => {
    const m = new Mesh(
      new PlaneGeometry(1.58, 0.98),
      new MeshStandardMaterial({ map, roughness: 0.88 }),
    );
    m.position.z = z;
    if (z < 0) m.rotation.y = Math.PI;
    card.add(m);
  };
  side(front, 0.0125);
  side(back, -0.0125);
  card.add(body);
  scene.add(card);

  // Per-sheet constants, computed once. Top sheet first: the camera is always
  // above the pile, so the GPU can skip every sheet hidden under a drawn one.
  const sheets = Array.from({ length: SHEETS - 1 }, (_, i) => {
    const r = SHEETS - 1 - i;
    return {
      r,
      dx: (noise(r) - 0.5) * 0.034 + Math.sin(r * 0.021) * 0.03,
      dz: (noise(r + 500) - 0.5) * 0.05,
      turn: (noise(r + 900) - 0.5) * 0.035,
      angle: r * 2.39996,
      radius: 2.25 + noise(r + 40) * 1.5,
      spin: (noise(r + 70) - 0.5) * 2.4,
      tiltX: (noise(r + 11) - 0.5) * 1.0,
      tiltZ: (noise(r + 23) - 0.5) * 1.0,
      shade: 0.86 + noise(r + 300) * 0.14,
    };
  });
  const proxy = new Object3D();
  const tint = new Color();
  const up = new Vector3();
  let width = 1,
    height = 1,
    scale = 1;

  function placePile(p: number) {
    const left = sheetsLeft(p);
    const top = SHEETS * THICK;
    // The beam runs from the top edge down to the answer.
    const beam = mix(top + 0.2, 0, ramp(0.12, 0.25, p));
    const lit = p > 0.11 && p < 0.34;
    bend.value = 0.34 * ramp(0.26, 0.36, p);
    pile.castShadow = p < 0.27;
    let shown = 0;
    for (const s of sheets) {
      // Sheets just below the camera are swept aside, then dropped.
      const away = clamp((s.r - left) / 34 + (left < SHEETS - 1 ? 0.25 : 0));
      const gone = p >= 0.58 || (s.r > left && (s.r - left) / 34 > 1);
      if (gone) continue;
      const open = ramp(0.25 + (1 - s.r / SHEETS) * 0.05, 0.36, p);
      const a = s.angle + (1 - left / SHEETS) * 1.5;
      const radius = s.radius * open + away * away * 5 * open;
      proxy.position.set(
        s.dx + Math.cos(a) * radius,
        mix(s.r * THICK, 0.25 + s.r * OPEN_GAP, open),
        s.dz + Math.sin(a) * radius,
      );
      proxy.rotation.set(
        s.tiltX * open,
        s.turn + s.spin * open,
        s.tiltZ * open,
      );
      proxy.updateMatrix();
      pile.setMatrixAt(shown, proxy.matrix);
      tint.setScalar(s.shade);
      if (lit) {
        const d = Math.abs(s.r * THICK - beam);
        tint.lerp(MARKER, clamp(1 - d / 0.085) * (1 - open));
      }
      pile.setColorAt(shown, tint);
      shown++;
    }
    // Sheets leave from the top, so the rest keep their own curl.
    dropped.value = sheets.length - shown;
    pile.count = shown;
    pile.visible = shown > 0;
    pile.instanceMatrix.needsUpdate = true;
    if (pile.instanceColor) pile.instanceColor.needsUpdate = true;
  }

  function placePen(p: number) {
    let i = 0;
    while (i < penShots.length - 2 && p > penShots[i + 1][0]) i++;
    const a = [...penShots[i]],
      b = [...penShots[i + 1]];
    const drawn = clamp(mark.value * lines, 0, lines - 0.0001);
    const nib = spot(Math.floor(drawn), drawn % 1);
    for (const k of [a, b])
      if (k[5] === -0.45) {
        k[1] = nib.x;
        k[2] = 0.006;
        k[3] = nib.z;
      }
    const t = ramp(a[0], b[0], p);
    const m = (n: number) => mix(a[n], b[n], t);
    pen.position.set(m(1), m(2) + Math.sin(t * Math.PI) * 0.5, m(3));
    pen.rotation.set(m(4), m(6), m(5), "YXZ");
  }

  function placeCard(p: number) {
    const lift = ramp(0.755, 0.815, p),
      rest = ramp(0.89, 0.97, p);
    card.visible = lift > 0.001;
    card.position.set(
      mix(0, 1.15, rest),
      mix(mix(0.02, 0.92, lift), 0.03, rest) + Math.sin(rest * Math.PI) * 0.25,
      mix(mix(middle.z, 0.25, lift), 1.12, rest),
    );
    // Lies flat like the line it came from, stands up, then turns over.
    card.rotation.set(
      mix(mix(-Math.PI / 2, -0.3, lift), -Math.PI / 2, rest),
      Math.PI * ramp(0.835, 0.865, p),
      mix(0, 0.12, rest),
      "XYZ",
    );
    card.scale.set(1, mix(0.12, 1, lift), 1);
  }

  return {
    draw(p, pointer) {
      mark.value = clamp((p - MARK[0]) / (MARK[1] - MARK[0]));
      placePile(p);
      placePen(p);
      placeCard(p);
      const shot = cameraAt(p, path);
      const sway = 1 - shot.down;
      view.position.set(
        shot.pos[0] + pointer.x * 0.16 * sway,
        shot.pos[1] - pointer.y * 0.09 * sway,
        shot.pos[2],
      );
      view.up.copy(up.set(0, 1 - shot.down, -shot.down).normalize());
      view.lookAt(shot.look[0], shot.look[1], shot.look[2]);
      view.setViewOffset(
        width,
        height,
        shot.shift[0] * width,
        shot.shift[1] * height,
        width,
        height,
      );
      key.position.x = -3.6 + pointer.x * 0.9;
      const inside = ramp(0.29, 0.37, p) * (1 - ramp(0.58, 0.66, p));
      lamp.position.copy(view.position);
      lamp.intensity = inside * 3.2;
      goal.intensity = ramp(0.33, 0.42, p) * (1 - ramp(0.56, 0.65, p)) * 8;
      key.intensity = mix(3.4, 0.35, inside);
      rim.intensity = 0.55 * (1 - inside);
      sky.intensity = mix(0.42, 0.16, inside);
      renderer.render(scene, view);
    },
    resize(tall) {
      // Rotating a tablet swaps the camera path along with the page layout.
      if (tall !== undefined) path = shots(tall, middle);
      width = canvas.clientWidth || 1;
      height = canvas.clientHeight || 1;
      const cap = 1.5;
      renderer.setPixelRatio(Math.min(devicePixelRatio, cap) * scale);
      renderer.setSize(width, height, false);
      view.aspect = width / height;
      view.updateProjectionMatrix();
    },
    quality(next) {
      scale = next;
      this.resize();
    },
    dispose() {
      scene.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        for (const x of [m.material].flat()) x.dispose();
      });
      pile.dispose();
      textures.forEach((t) => t.dispose());
      renderer.dispose();
    },
  };
}
