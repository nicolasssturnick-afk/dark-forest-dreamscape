import { Camera } from "./camera";
import { TouchInput, STICK_RADIUS } from "./input";
import { createTestMap, resolveCollisions } from "./map";
import { drawWorld, drawFog, drawStick } from "./render";
import { drawLightMask, drawTorchGlow } from "./lighting";
import { LIGHT, PLAYER } from "./config/player";

export class Engine {
  private ctx: CanvasRenderingContext2D;
  private sharp = document.createElement("canvas");
  private sctx = this.sharp.getContext("2d")!;
  private blur = document.createElement("canvas");
  private bctx = this.blur.getContext("2d")!;
  private light = document.createElement("canvas");
  private lctx = this.light.getContext("2d")!;
  private cam = new Camera();
  private map = createTestMap();
  input: TouchInput;
  player = { x: 0, y: 0, angle: 0, walk: 0, health: PLAYER.maxHealth, stamina: PLAYER.maxStamina };
  private raf = 0; private last = 0; private t = 0;
  private dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  paused = false;
  onFps?: (fps: number) => void;
  private frames = 0; private fpsT = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    this.input = new TouchInput(canvas);
    this.player.x = this.map.width / 2; this.player.y = this.map.height / 2;
    this.cam.snap(this.player.x, this.player.y);
    this.resize(); window.addEventListener("resize", this.resize);
    this.raf = requestAnimationFrame(this.loop);
  }
  destroy() { cancelAnimationFrame(this.raf); window.removeEventListener("resize", this.resize); this.input.destroy(); }

  private resize = () => {
    const w = window.innerWidth, h = window.innerHeight, d = this.dpr;
    for (const c of [this.canvas, this.sharp, this.light]) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    this.canvas.style.width = w + "px"; this.canvas.style.height = h + "px";
    this.blur.width = Math.max(1, Math.round(w / 6)); this.blur.height = Math.max(1, Math.round(h / 6));
    this.cam.w = w; this.cam.h = h;
  };

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0); this.last = now;
    this.frames++; this.fpsT += dt;
    if (this.fpsT >= 0.5) { this.onFps?.(Math.round(this.frames / this.fpsT)); this.frames = 0; this.fpsT = 0; }
    if (!this.paused) this.update(dt);
    this.draw();
  };

  private update(dt: number) {
    this.t += dt;
    const p = this.player, mv = this.input.moveVector(), a = this.input.aim;
    p.x += mv.x * PLAYER.speed * dt; p.y += mv.y * PLAYER.speed * dt;
    resolveCollisions(this.map, p, PLAYER.radius);
    const mm = Math.hypot(mv.x, mv.y);
    p.walk += mm * dt * 12;
    if (a.active && Math.hypot(a.dx, a.dy) > 0.2) p.angle = lerpAngle(p.angle, Math.atan2(a.dy, a.dx), 1 - Math.exp(-18 * dt));
    else if (mm > 0.2) p.angle = lerpAngle(p.angle, Math.atan2(mv.y, mv.x), 1 - Math.exp(-6 * dt));
    this.cam.follow(p.x + Math.cos(p.angle) * 40, p.y + Math.sin(p.angle) * 40, dt);
  }

  private draw() {
    const d = this.dpr, { cam, map, player: p, t } = this;
    const s = this.sctx;
    s.setTransform(d, 0, 0, d, 0, 0);
    drawWorld(s, cam, map, p, t);
    drawTorchGlow(s, cam, map);
    // camada borrada e escura (fora da luz)
    this.bctx.imageSmoothingEnabled = true;
    this.bctx.drawImage(this.sharp, 0, 0, this.blur.width, this.blur.height);
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = "#000"; c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    c.imageSmoothingEnabled = true;
    c.globalAlpha = LIGHT.ambientVisibility;
    c.drawImage(this.blur, 0, 0, this.canvas.width, this.canvas.height);
    c.globalAlpha = 1;
    // camada nítida recortada pela luz
    const l = this.lctx;
    l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = "source-over";
    l.clearRect(0, 0, this.light.width, this.light.height);
    l.setTransform(d, 0, 0, d, 0, 0);
    drawLightMask(l, cam, p.x, p.y, p.angle, map, t);
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalCompositeOperation = "source-in";
    l.drawImage(this.sharp, 0, 0);
    l.globalCompositeOperation = "source-over";
    c.drawImage(this.light, 0, 0);
    c.setTransform(d, 0, 0, d, 0, 0);
    drawFog(c, cam, t);
    // vinheta
    const v = c.createRadialGradient(cam.w / 2, cam.h / 2, Math.min(cam.w, cam.h) * 0.35, cam.w / 2, cam.h / 2, Math.max(cam.w, cam.h) * 0.7);
    v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.7)");
    c.fillStyle = v; c.fillRect(0, 0, cam.w, cam.h);
    drawStick(c, this.input.move, 110, cam.h - 100, STICK_RADIUS);
    drawStick(c, this.input.aim, cam.w - 230, cam.h - 100, STICK_RADIUS);
  }
}

function lerpAngle(a: number, b: number, k: number) {
  let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}
