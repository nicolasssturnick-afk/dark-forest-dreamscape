export interface Stick { active: boolean; id: number; ox: number; oy: number; dx: number; dy: number }
const mk = (): Stick => ({ active: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 });
export const STICK_RADIUS = 55;

export class TouchInput {
  move = mk(); aim = mk();
  keys = new Set<string>();
  private el: HTMLElement;
  constructor(el: HTMLElement) {
    this.el = el;
    el.addEventListener("pointerdown", this.down);
    window.addEventListener("pointermove", this.mv);
    window.addEventListener("pointerup", this.up);
    window.addEventListener("pointercancel", this.up);
    window.addEventListener("keydown", this.kd);
    window.addEventListener("keyup", this.ku);
  }
  destroy() {
    this.el.removeEventListener("pointerdown", this.down);
    window.removeEventListener("pointermove", this.mv);
    window.removeEventListener("pointerup", this.up);
    window.removeEventListener("pointercancel", this.up);
    window.removeEventListener("keydown", this.kd);
    window.removeEventListener("keyup", this.ku);
  }
  private kd = (e: KeyboardEvent) => this.keys.add(e.key.toLowerCase());
  private ku = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase());
  private down = (e: PointerEvent) => {
    const left = e.clientX < window.innerWidth / 2;
    const s = left ? this.move : this.aim;
    if (s.active) return;
    Object.assign(s, { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 });
  };
  private mv = (e: PointerEvent) => {
    for (const s of [this.move, this.aim]) {
      if (!s.active || s.id !== e.pointerId) continue;
      let dx = e.clientX - s.ox, dy = e.clientY - s.oy;
      const d = Math.hypot(dx, dy);
      if (d > STICK_RADIUS) { dx = (dx / d) * STICK_RADIUS; dy = (dy / d) * STICK_RADIUS; }
      s.dx = dx / STICK_RADIUS; s.dy = dy / STICK_RADIUS;
    }
  };
  private up = (e: PointerEvent) => {
    for (const s of [this.move, this.aim]) if (s.id === e.pointerId) Object.assign(s, mk());
  };
  moveVector() {
    let x = this.move.dx, y = this.move.dy;
    const k = this.keys;
    if (k.has("w")) y -= 1; if (k.has("s")) y += 1; if (k.has("a")) x -= 1; if (k.has("d")) x += 1;
    const m = Math.hypot(x, y);
    return m > 1 ? { x: x / m, y: y / m } : { x, y };
  }
}
