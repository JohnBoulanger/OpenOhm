import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CustomBlending,
  Group,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  NeutralToneMapping,
  OneFactor,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  Spherical,
  SRGBColorSpace,
  type Texture,
  Vector3,
  WebGLRenderer,
  ZeroFactor,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import type { Drawing } from "../../preload";
import { placeLabels, type Area } from "./labels";
import { addDaylight } from "./light";
import { partObject } from "./partObject";

export type View = { apart: boolean; dark: boolean };
type Vec = [number, number, number];
type Thing = Drawing["things"][number];
type Light = Thing["lights"][number];
type Piece = Drawing["case"]["shell"];
type Moving = {
  object: Group;
  under: Mesh<PlaneGeometry, MeshBasicMaterial>;
  apart: Vector3;
  onlyApart: boolean;
};

const barHeight = 140;
const moveTime = 700;
const together = { turn: -32, tilt: 68 };
const takenApart = {
  left: { turn: -24, tilt: 66 },
  right: { turn: -24, tilt: 66 },
  front: { turn: -70, tilt: 64 },
  back: { turn: -70, tilt: 64 },
  top: { turn: -30, tilt: 78 },
  bottom: { turn: -30, tilt: 78 },
};
const fill = { across: 0.84, up: 0.7 };
const raised = 0.045;

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const vector = (v: Vec) => new Vector3(...v);

const colourOf = (name: string) =>
  new Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim());

function softPicture(strength: (across: number, up: number) => number) {
  const size = 128;
  const image = new ImageData(size, size);
  for (let index = 0; index < size * size; index++) {
    const across = ((index % size) + 0.5) / (size / 2) - 1;
    const up = (Math.floor(index / size) + 0.5) / (size / 2) - 1;
    image.data.fill(255 * strength(across, up), 4 * index, 4 * index + 3);
    image.data[4 * index + 3] = 255;
  }
  const canvas = new OffscreenCanvas(size, size);
  canvas.getContext("2d")!.putImageData(image, 0, 0);
  return new CanvasTexture(canvas);
}

async function readPicture(bytes: Uint8Array) {
  const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
  const canvas = new OffscreenCanvas(image.width, image.height);
  const pen = canvas.getContext("2d")!;
  pen.drawImage(image, 0, 0);
  image.close();
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  const dot = (index: number) =>
    new Color().setRGB(
      (data[4 * index] ?? 0) / 255,
      (data[4 * index + 1] ?? 0) / 255,
      (data[4 * index + 2] ?? 0) / 255,
      SRGBColorSpace,
    );
  const dots = Array.from({ length: data.length / 4 }, (_, index) => dot(index));
  const total = dots.reduce((sum, one) => sum.add(one), new Color(0, 0, 0));
  return { canvas, dots, mean: total.multiplyScalar(1 / dots.length) };
}

function pieceObject({ points, triangles }: Piece, colour: Color) {
  const shape = new BufferGeometry();
  shape.setAttribute("position", new BufferAttribute(points, 3));
  shape.setIndex(new BufferAttribute(triangles, 1));
  const mesh = new Mesh(
    toCreasedNormals(shape.toNonIndexed(), 0.5),
    new MeshStandardMaterial({ color: colour, roughness: 0.62 }),
  );
  mesh.castShadow = mesh.receiveShadow = true;
  return new Group().add(mesh);
}

function thingObject({ shapes, copies }: Thing) {
  const all = new Group();
  const model = partObject(shapes);
  for (const { x, y, z, move } of copies) {
    const copy = model.clone();
    new Matrix4()
      .makeBasis(vector(x), vector(y), vector(z))
      .setPosition(...move)
      .decompose(copy.position, copy.quaternion, copy.scale);
    all.add(copy);
  }
  return new Group().add(all);
}

async function litObject(lights: Light[], bytes: Uint8Array, spot: Texture) {
  const { canvas, dots, mean } = await readPicture(bytes);
  const object = new Group();
  const glows: Group = new Group();

  lights.forEach((light, index) => {
    const isScreen = lights.length === 1 && !light.round;
    const colour = isScreen ? mean : (dots[index % dots.length] ?? mean);
    const [right, up, out] = [vector(light.right), vector(light.up), vector(light.out)];
    const facing = new Matrix4().makeBasis(
      right.clone().normalize(),
      up.clone().normalize(),
      out.clone().normalize(),
    );
    const put = <One extends Mesh>(mesh: One, away: number) => {
      mesh.quaternion.setFromRotationMatrix(facing);
      mesh.position.copy(vector(light.middle)).addScaledVector(out, away);
      return mesh;
    };
    const [width, height] = [2 * right.length(), 2 * up.length()];

    const face = new MeshBasicMaterial({ toneMapped: false });
    if (isScreen) {
      face.map = new CanvasTexture(canvas);
      face.map.colorSpace = SRGBColorSpace;
      face.map.magFilter = NearestFilter;
      face.map.anisotropy = 8;
    } else face.color = colour;
    const shape = light.round
      ? new CircleGeometry(width / 2, 32)
      : new PlaneGeometry(width, height);
    object.add(put(new Mesh(shape, face), 0.05));

    const strongest = Math.max(colour.r, colour.g, colour.b, 0.001);
    const halo = new MeshBasicMaterial({
      map: spot,
      color: colour.clone().multiplyScalar(0.2 / strongest),
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
      depthWrite: false,
      toneMapped: false,
    });
    const spread = 1.6 * Math.max(width, height);
    glows.add(put(new Mesh(new PlaneGeometry(width + spread, height + spread), halo), 7.2));

    const shine = new PointLight(
      colour.clone().multiplyScalar(1 / strongest),
      (isScreen ? 95 : 30) * Math.sqrt(width * height),
    );
    shine.position.copy(vector(light.middle)).addScaledVector(out, isScreen ? 38 : 8);
    glows.add(shine);
  });

  glows.visible = false;
  object.add(glows);
  return { object, glows };
}

const fadeOut = (far: number) => 1 - MathUtils.smoothstep(Math.abs(far), 0.1, 1);

const boxOf = (object: Group) => new Box3().setFromObject(object.children[0]!);

function throwAway(object: Object3D, kept: Texture) {
  object.traverse((one) => {
    if (!(one instanceof Mesh)) return;
    const { geometry, material } = one as Mesh<BufferGeometry, MeshBasicMaterial>;
    geometry.dispose();
    if (material.map !== kept) material.map?.dispose();
    material.dispose();
  });
}

export function openStage(box: HTMLElement, labels: HTMLElement, reopen: () => void) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement;
  canvas.addEventListener("webglcontextrestored", reopen);
  box.append(canvas);

  const scene = new Scene();
  const day = addDaylight(scene, renderer);
  const camera = new PerspectiveCamera(24, 1, 10, 10_000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minPolarAngle = 0.1;
  controls.maxPolarAngle = 1.62;

  const spot = softPicture((across, up) => Math.max(0, 1 - Math.hypot(across, up)) ** 2);
  const pool = softPicture((across, up) => fadeOut(across) * fadeOut(up));
  const flat = new PlaneGeometry(1, 1);
  const table = new Mesh(
    flat,
    new MeshStandardMaterial({
      alphaMap: spot,
      color: "dimgray",
      transparent: true,
      roughness: 0.9,
      dithering: true,
    }),
  );

  let moving: Moving[] = [];
  let glows: Group[] = [];
  let view: View = { apart: false, dark: false };
  let turnedByHand = false;
  let opens: Drawing["case"]["opens"] = "back";
  let apartness = 0;
  let ground = 0;
  let next = 0;
  let shows = 0;
  let move: { start: number; time: number; step: (t: number) => void } | undefined;

  const askToDraw = () => {
    next ||= requestAnimationFrame(frame);
  };

  function frame(now: number) {
    next = 0;
    if (move) {
      const t = move.time === 0 ? 1 : Math.min(1, (now - move.start) / move.time);
      move.step(ease(t));
      if (t === 1) {
        move = undefined;
        controls.enabled = true;
      }
      renderer.shadowMap.needsUpdate = true;
      askToDraw();
    } else controls.update();
    renderer.render(scene, camera);
    nameParts();
  }

  function place(amount: number) {
    apartness = amount;
    for (const { object, under, apart, onlyApart } of moving) {
      object.position.copy(apart).multiplyScalar(onlyApart ? 1 : amount);
      object.visible = under.visible = !onlyApart || amount > 0.5;
      const { min, max } = boxOf(object);
      const height = min.z - ground;
      const spread = 26 + height * 0.9;
      under.position.set((min.x + max.x) / 2 + 4, (min.y + max.y) / 2 - 4, ground - 0.04);
      under.scale.set(max.x - min.x + spread, max.y - min.y + spread, 1);
      under.material.opacity = 0.5 / (1 + height / 45);
    }
  }

  function around(amount: number) {
    const before = apartness;
    place(amount);
    scene.updateMatrixWorld(true);
    const whole = new Box3();
    for (const { object } of moving) if (object.visible) whole.union(boxOf(object));
    place(before);
    return whole;
  }

  const cornersOf = ({ min, max }: Box3) =>
    [0, 1, 2, 3, 4, 5, 6, 7].map(
      (at) => new Vector3(at & 1 ? max.x : min.x, at & 2 ? max.y : min.y, at & 4 ? max.z : min.z),
    );

  function distanceFor(whole: Box3, turn: number, tilt: number) {
    const middle = whole.getCenter(new Vector3());
    const towards = new Vector3(
      Math.sin(tilt) * Math.sin(turn),
      -Math.sin(tilt) * Math.cos(turn),
      Math.cos(tilt),
    );
    const across = new Vector3(Math.cos(turn), Math.sin(turn), 0);
    const up = towards.clone().cross(across);
    const reach = Math.tan(MathUtils.degToRad(camera.fov / 2));
    return Math.max(
      ...cornersOf(whole).map((corner) => {
        const from = corner.sub(middle);
        const beside = Math.abs(from.dot(across)) / (reach * camera.aspect * fill.across);
        const above = Math.abs(from.dot(up)) / (reach * fill.up);
        return Math.max(beside, above) + from.dot(towards);
      }),
    );
  }

  function goTo(time: number) {
    const amount = view.apart ? 1 : 0;
    const look = view.apart ? takenApart[opens] : together;
    const [turn, tilt] = [MathUtils.degToRad(look.turn), MathUtils.degToRad(look.tilt)];
    const whole = around(amount);
    const middle = whole.getCenter(new Vector3());
    const far = distanceFor(whole, turn, tilt);
    controls.minDistance = far / 2.5;
    controls.maxDistance = far * 1.8;

    const size = whole.getSize(new Vector3()).length();
    day.sun.target.position.copy(middle);
    day.sun.position.copy(middle).add(new Vector3(-0.75, -0.4, 1.5).multiplyScalar(size));
    const { camera: eye } = day.sun.shadow;
    eye.left = eye.bottom = -size;
    eye.right = eye.top = size;
    eye.far = 4 * size;
    eye.updateProjectionMatrix();

    const from = {
      amount: apartness,
      middle: controls.target.clone(),
      ...polar(camera.position.clone().sub(controls.target)),
    };
    controls.enabled = false;
    move = {
      start: performance.now(),
      time,
      step(t) {
        place(MathUtils.lerp(from.amount, amount, t));
        controls.target.lerpVectors(from.middle, middle, t);
        const at = {
          far: MathUtils.lerp(from.far, far, t),
          tilt: MathUtils.lerp(from.tilt, tilt, t),
          turn: MathUtils.lerp(from.turn, turn, t),
        };
        camera.position
          .set(
            Math.sin(at.tilt) * Math.sin(at.turn),
            -Math.sin(at.tilt) * Math.cos(at.turn),
            Math.cos(at.tilt),
          )
          .multiplyScalar(at.far)
          .add(controls.target);
        camera.lookAt(controls.target);
      },
    };
    turnedByHand = false;
    askToDraw();
  }

  const polar = (from: Vector3) => {
    const { radius, phi, theta } = new Spherical().setFromCartesianCoords(from.x, from.z, -from.y);
    return { far: radius, tilt: phi, turn: theta };
  };

  function nameParts() {
    const isShown = view.apart && !move;
    labels.hidden = !isShown;
    if (!isShown) return;
    const { clientWidth, clientHeight } = box;
    const areas = moving.map(({ object }): Area => {
      const points = cornersOf(boxOf(object)).map((corner) => corner.project(camera));
      const across = points.map(({ x }) => ((x + 1) / 2) * clientWidth);
      const down = points.map(({ y }) => ((1 - y) / 2) * clientHeight);
      return {
        left: Math.min(...across),
        right: Math.max(...across),
        top: Math.min(...down),
        bottom: Math.max(...down),
      };
    });
    placeLabels([...labels.children] as HTMLElement[], areas, {
      left: 0,
      top: 0,
      right: clientWidth,
      bottom: clientHeight - barHeight,
    });
  }

  function fit() {
    const { clientWidth, clientHeight } = box;
    if (clientWidth === 0 || clientHeight === 0 || moving.length === 0) return;
    renderer.setSize(clientWidth, clientHeight);
    camera.aspect = clientWidth / clientHeight;
    camera.setViewOffset(
      clientWidth,
      clientHeight,
      0,
      raised * clientHeight,
      clientWidth,
      clientHeight,
    );
    if (turnedByHand) askToDraw();
    else goTo(0);
  }

  function setLights(dark: boolean) {
    scene.environmentIntensity = dark ? 0.1 : 0.55;
    day.sun.intensity = dark ? 0.3 : 1.6;
    day.sun.color.set(dark ? "lavender" : "white");
    table.visible = dark;
    for (const glow of glows) glow.visible = dark;
    renderer.shadowMap.needsUpdate = true;
    askToDraw();
  }

  function turnWithKeys(event: KeyboardEvent) {
    const step = Math.PI / 12;
    if (event.key === "ArrowLeft") controls.rotateLeft(step);
    else if (event.key === "ArrowRight") controls.rotateLeft(-step);
    else if (event.key === "ArrowUp") controls.rotateUp(step);
    else if (event.key === "ArrowDown") controls.rotateUp(-step);
    else return;
    event.preventDefault();
    turnedByHand = true;
    askToDraw();
  }

  const resized = new ResizeObserver(fit);
  resized.observe(box);
  controls.addEventListener("change", askToDraw);
  controls.addEventListener("start", () => {
    turnedByHand = true;
  });
  box.addEventListener("keydown", turnWithKeys);

  return {
    async show(drawing: Drawing, pictures: Record<string, Uint8Array>) {
      const turn = ++shows;
      const { case: made, things, apart } = drawing;
      const colour = colourOf(`--case-${made.colour}`);
      const lit = await Promise.all(
        things.map(async ({ lights, shows }) => {
          const bytes = shows && pictures[shows];
          return bytes && lights.length > 0 ? litObject(lights, bytes, spot) : undefined;
        }),
      );
      if (turn !== shows) return lit.forEach((one) => one && throwAway(one.object, spot));
      for (const { object, under } of moving) {
        scene.remove(object, under);
        throwAway(object, spot);
        under.material.dispose();
      }
      ground = apart.floor;
      opens = made.opens;
      glows = lit.flatMap((one) => (one ? [one.glows] : []));
      const underneath = () =>
        new Mesh(
          flat,
          new MeshBasicMaterial({
            alphaMap: pool,
            color: "black",
            transparent: true,
            depthWrite: false,
          }),
        );
      moving = [
        ...(["shell", "lid"] as const).map((piece) => ({
          object: pieceObject(made[piece], colour),
          under: underneath(),
          apart: vector(apart[piece]),
          onlyApart: false,
        })),
        ...things.map((thing, index) => {
          const object = thingObject(thing);
          const light = lit[index];
          if (light) object.add(light.object);
          return {
            object,
            under: underneath(),
            apart: vector(apart.things[index]!),
            onlyApart: thing.sits === "on the floor",
          };
        }),
      ];
      scene.add(...moving.flatMap(({ object, under }) => [object, under]), table);
      table.position.z = ground - 0.05;
      table.scale.setScalar(1100);
      place(view.apart ? 1 : 0);
      setLights(view.dark);
      fit();
    },
    look(to: View) {
      const isSame = to.apart === view.apart;
      view = to;
      setLights(to.dark);
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!isSame && moving.length > 0) goTo(calm ? 0 : moveTime);
    },
    close() {
      shows = -1;
      cancelAnimationFrame(next);
      canvas.removeEventListener("webglcontextrestored", reopen);
      resized.disconnect();
      box.removeEventListener("keydown", turnWithKeys);
      controls.dispose();
      throwAway(scene, spot);
      spot.dispose();
      pool.dispose();
      day.close();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
