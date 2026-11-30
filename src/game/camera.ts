import { PerspectiveCamera } from "three";

const CAMERA_HEIGHT = 560;
const CAMERA_ANGLE = 70 * Math.PI / 180;
const CAMERA_BACK = CAMERA_HEIGHT / Math.tan(CAMERA_ANGLE);

/** A lógica continua em x/y; a câmera Three converte y do jogo para z. */
export class Camera {
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  readonly view = new PerspectiveCamera(48, 1, 1, 2200);

  follow(tx: number, ty: number, dt: number) {
    const k = 1 - Math.exp(-8 * dt);
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
  }

  snap(tx: number, ty: number) {
    this.x = tx;
    this.y = ty;
  }

  resizeView(w: number, h: number) {
    this.view.aspect = w / Math.max(1, h);
    this.view.updateProjectionMatrix();
  }

  syncView(shakeX = 0, shakeY = 0) {
    const x = this.x + shakeX;
    const z = this.y + shakeY;
    this.view.position.set(x, CAMERA_HEIGHT, z + CAMERA_BACK);
    this.view.lookAt(x, 0, z);
    this.view.updateMatrixWorld();
  }

  get left() { return this.x - this.w / 2; }
  get top() { return this.y - this.h / 2; }

  visible(x: number, y: number, r: number) {
    return x + r > this.left && x - r < this.left + this.w && y + r > this.top && y - r < this.top + this.h;
  }
}
