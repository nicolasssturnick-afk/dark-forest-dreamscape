export class Camera {
  x = 0; y = 0; w = 0; h = 0;
  follow(tx: number, ty: number, dt: number) {
    const k = 1 - Math.exp(-8 * dt);
    this.x += (tx - this.x) * k; this.y += (ty - this.y) * k;
  }
  snap(tx: number, ty: number) { this.x = tx; this.y = ty; }
  get left() { return this.x - this.w / 2; }
  get top() { return this.y - this.h / 2; }
  visible(x: number, y: number, r: number) {
    return x + r > this.left && x - r < this.left + this.w && y + r > this.top && y - r < this.top + this.h;
  }
}
