import {
  Box3,
  Group,
  Mesh,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  Sphere,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
  type Object3D,
} from "three";
import { addDaylight } from "../gadget/light";

const [width, height] = [640, 348];
const view = new Vector3(-0.55, -1, 0.8).normalize();
const towardsSun = new Vector3(-0.75, -0.4, 1.5);

function openStudio() {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height, false);
  renderer.toneMapping = NeutralToneMapping;
  const scene = new Scene();
  const { sun } = addDaylight(scene, renderer);
  sun.position.copy(towardsSun).multiplyScalar(4);
  Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.1, far: 16 });
  const floor = new Mesh(new PlaneGeometry(20, 20), new ShadowMaterial({ opacity: 0.22 }));
  floor.receiveShadow = true;
  scene.add(floor);
  const camera = new PerspectiveCamera(24, width / height, 0.1, 50);
  camera.up.set(0, 0, 1);

  return (object: Object3D) => {
    const box = new Box3().setFromObject(object);
    const middle = box.getCenter(new Vector3());
    const { radius } = box.getBoundingSphere(new Sphere());
    object.position.set(-middle.x, -middle.y, -box.min.z);
    const scaled = new Group().add(object);
    scaled.scale.setScalar(1 / radius);
    scene.add(scaled);

    const target = new Vector3(0, 0, (middle.z - box.min.z) / radius);
    camera.position.copy(view).multiplyScalar(5.2).add(target);
    camera.lookAt(target);
    renderer.render(scene, camera);
    scene.remove(scaled);
    object.traverse((one) => {
      if (!(one instanceof Mesh)) return;
      const { geometry, material } = one as Mesh<BufferGeometry, Material>;
      geometry.dispose();
      material.dispose();
    });
    return renderer.domElement.toDataURL("image/webp", 0.9);
  };
}

let studio: ReturnType<typeof openStudio> | undefined;

export function still(object: Object3D) {
  try {
    return (studio ??= openStudio())(object);
  } catch {
    return "";
  }
}
