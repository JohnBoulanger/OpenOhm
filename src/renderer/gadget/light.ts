import {
  DirectionalLight,
  PMREMGenerator,
  VSMShadowMap,
  type Scene,
  type WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export function addDaylight(scene: Scene, renderer: WebGLRenderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;

  const maker = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const surroundings = maker.fromScene(room, 0.04);
  room.dispose();
  maker.dispose();
  scene.environment = surroundings.texture;
  scene.environmentIntensity = 0.55;
  scene.environmentRotation.x = Math.PI / 2;

  const sun = new DirectionalLight("white", 1.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 6;
  sun.shadow.blurSamples = 12;
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);

  return {
    sun,
    close() {
      surroundings.dispose();
      sun.dispose();
    },
  };
}
