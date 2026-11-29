import { Camera } from "./camera";
import { TouchInput, STICK_RADIUS } from "./input";
import { createTestMap, resolveCollisions, streamChunks, moveOnLand, reveal, walkable } from "./map";
import { drawWorld, drawFog, drawStick, drawPlayer } from "./render";
import { drawLightMask, drawTorchGlow } from "./lighting";
import { LIGHT, PLAYER } from "./config/player";
import { Combat } from "./combat";
import { Survival } from "./survival";
import { RESOURCES } from "./config/resources";
import { EFFECTS } from "./config/animations";
import { WORLD } from "./config/world";
import { loadGame, writeGame } from "./save";
import type { Slot } from "./inventory";
function context2d(canvas: HTMLCanvasElement) { const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("Canvas indisponível"); return ctx; }

export interface HudState { health: number; stamina: number; souls: number; weapon: string; ammo: number | null; reserve: number; mag: number; reloading: boolean; exhausted: boolean; dead: boolean; killed: number; day: number; phase: string; slots: (Slot | null)[]; target: string; progress: number; message: string; saved: boolean }

export class Engine {
  private ctx: CanvasRenderingContext2D;
  private sharp = document.createElement("canvas");
  private sctx = context2d(this.sharp);
  private blur = document.createElement("canvas");
  private bctx = context2d(this.blur);
  private light = document.createElement("canvas");
  private lctx = context2d(this.light);
  private cam = new Camera();
  private map = createTestMap();
  input: TouchInput;
  player = { x: 0, y: 0, angle: 0, walk: 0, health: PLAYER.maxHealth, stamina: PLAYER.maxStamina, souls: 0 };
  combat = new Combat();
  survival = new Survival();
  saved = false;
  hasSave = false;
  private saveT = 0;
  private chunkT = 0;
  attackHeld = false;
  dead = false;
  onHud?: (h: HudState) => void;
  private hudT = 0;
  private moving = 0;
  private raf = 0; private last = 0; private t = 0;
  private dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  paused = false;
  onFps?: (fps: number) => void;
  private frames = 0; private fpsT = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = context2d(canvas);
    this.input = new TouchInput(canvas);
    this.reset();
    this.resize(); window.addEventListener("resize", this.resize);
    this.hasSave = loadGame() !== null; this.paused = this.hasSave;
    window.addEventListener("pagehide", this.save);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.raf = requestAnimationFrame(this.loop);
  }
  save = () => {
    if (this.hasSave || this.dead) return;
    const c = this.combat, world = this.survival;
    this.saved = writeGame({version:3,seed:WORLD.seed,player:{...this.player},seconds:world.seconds,slots:world.inventory.slots,explored:[...this.map.explored],revealedObjects:this.map.revealedObjects,resources:this.map.changes,chests:world.chests,combat:{weaponIndex:c.weaponIndex,mag:c.mag,reserve:c.reserve,killed:c.killed}});
  };
  private onVisibility = () => { if (document.hidden) { this.save(); this.attackHeld = false; this.survival.held = false; this.input.keys.clear(); } };
  continueGame() {
    const saved = loadGame(); if (!saved) { this.hasSave=false;this.paused=false;return; }
    this.player={...saved.player};this.survival.restore(saved);this.map.changes=saved.resources;this.map.explored=new Set(saved.explored);this.map.revealedObjects=saved.revealedObjects;
    this.combat.weaponIndex=saved.combat.weaponIndex;this.combat.mag=saved.combat.mag;this.combat.reserve=saved.combat.reserve;this.combat.killed=saved.combat.killed;
    this.dead=this.player.health<=0;this.hasSave=false;this.paused=false;this.saved=true;
    this.cam.snap(this.player.x,this.player.y);streamChunks(this.map,this.player.x,this.player.y,this.cam.w,this.cam.h,this.survival.day.day);
  }
  get worldMap() { return this.map; }
  reset() {
    this.player = { x: this.map.width / 2, y: this.map.height / 2, angle: 0, walk: 0, health: PLAYER.maxHealth, stamina: PLAYER.maxStamina, souls: 0 };
    this.combat = new Combat(); this.survival = new Survival(); this.map = createTestMap(); this.dead = false; this.attackHeld = false; this.hasSave=false;this.paused=false;this.saved=false;
    streamChunks(this.map,this.player.x,this.player.y,this.cam.w||800,this.cam.h||400,1);reveal(this.map,this.player.x,this.player.y);
    this.cam.snap(this.player.x, this.player.y);
  }
  dodge() { if (!this.paused && !this.dead) { const m = this.input.moveVector(); this.combat.tryDodge(this.player, m.x, m.y); } }
  reload() { if (!this.dead) this.combat.startReload(); }
  switchWeapon() { if (!this.dead) this.combat.switchWeapon(); }
  hud(): HudState {
    const c = this.combat, w = c.weapon, p = this.player;
    return { health: p.health / PLAYER.maxHealth, stamina: p.stamina / PLAYER.maxStamina, souls: p.souls, weapon: w.nome, ammo: w.tipo === "fogo" ? c.mag[w.id] ?? 0 : null, reserve: c.reserve[w.id] ?? 0, mag: w.carregador ?? 0, reloading: c.reloadT > 0, exhausted: c.exhausted, dead: this.dead, killed: c.killed, day:this.survival.day.day, phase:this.survival.day.phase, slots:this.survival.inventory.slots.map(slot=>slot?{...slot}:null),target:this.survival.target ? 'hits' in this.survival.target ? `Coletar ${RESOURCES[this.survival.target.resource]?.nome ?? ''}` : 'Abrir baú' : '',progress:this.survival.progress,message:this.survival.messageT>0?this.survival.message:'',saved:this.saved };
  }
  destroy() { cancelAnimationFrame(this.raf); window.removeEventListener("resize", this.resize); this.input.destroy(); window.removeEventListener("pagehide",this.save);document.removeEventListener("visibilitychange",this.onVisibility); }

  private resize = () => {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight), d = this.dpr;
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
    if (!this.paused && !this.dead && !document.hidden) this.update(dt);
    this.saveT += dt; if (this.saveT > EFFECTS.autosave) { this.saveT=0;this.save(); }
    this.draw();
    this.hudT += dt;
    if (this.hudT > 0.08) { this.hudT = 0; this.onHud?.(this.hud()); }
  };

  private update(dt: number) {
    this.t += dt;
    const p = this.player, mv = this.input.moveVector();
    const k = this.input.keys;
    if (k.has(" ")) this.attackHeld = true;
    if (k.has("shift")) { k.delete("shift"); this.dodge(); }
    if (k.has("r")) { k.delete("r"); this.combat.startReload(); }
    if (k.has("q")) { k.delete("q"); this.switchWeapon(); }
    this.chunkT += dt; if (this.chunkT > .2) { this.chunkT=0;streamChunks(this.map,p.x,p.y,this.cam.w,this.cam.h,this.survival.day.day);reveal(this.map,p.x,p.y); }
    const oldX=p.x,oldY=p.y;
    if (this.combat.dodgeT <= 0) moveOnLand(this.map,p,mv.x*PLAYER.speed*dt,mv.y*PLAYER.speed*dt,PLAYER.radius);
    resolveCollisions(this.map, p, PLAYER.radius);
    const mm = Math.hypot(mv.x, mv.y);
    p.walk += mm * dt * 12;
    this.moving = this.combat.dodgeT > 0 ? 1 : Math.min(1, mm);
    const a = this.input.aim;
    if (a.active && Math.hypot(a.dx, a.dy) > 0.2) p.angle = lerpAngle(p.angle, Math.atan2(a.dy, a.dx), 1 - Math.exp(-18 * dt));
    else if (mm > 0.15) p.angle = lerpAngle(p.angle, Math.atan2(mv.y, mv.x), 1 - Math.exp(-14 * dt));
    this.survival.held = k.has("e") || this.survival.held;
    if (this.attackHeld && !this.survival.held) this.combat.tryAttack(p);
    if (k.has(" ")) this.attackHeld = false;
    this.survival.update(dt,this.map,p,this.combat);
    this.combat.worldDay=this.survival.day.day;this.combat.worldNight=this.survival.day.night;
    this.combat.update(dt, p, this.map, this.cam);
    resolveCollisions(this.map, p, PLAYER.radius);
    if (!walkable(this.map,p.x,p.y,PLAYER.radius)) {p.x=oldX;p.y=oldY;}
    if (p.health <= 0) { this.dead = true; this.attackHeld = false; this.onHud?.(this.hud()); }
    this.cam.follow(p.x + Math.cos(p.angle) * 40, p.y + Math.sin(p.angle) * 40, dt);
  }

  private draw() {
    const d = this.dpr, { cam, map, player: p, t } = this;
    const shk = this.combat.shake, ox = (Math.random() - 0.5) * shk * 14, oy = (Math.random() - 0.5) * shk * 14;
    cam.x += ox; cam.y += oy;
    const s = this.sctx;
    s.setTransform(d, 0, 0, d, 0, 0);
    const actors = this.combat.enemies.map(enemy=>({y:enemy.y,draw:(ctx: CanvasRenderingContext2D)=>this.combat.draw(ctx,cam,enemy)}));
    actors.push({y:p.y,draw:(ctx: CanvasRenderingContext2D)=>{ this.combat.drawWeapon(ctx,p,this.moving,"under");drawPlayer(ctx,p,this.moving,this.combat.hurt);if(this.survival.swing>0)this.survival.drawTool(ctx,p);else this.combat.drawWeapon(ctx,p,this.moving,"over"); }});
    actors.push({y:Infinity,draw:(ctx: CanvasRenderingContext2D)=>this.combat.draw(ctx,cam,undefined,true)});
    drawWorld(s,cam,map,p,t,actors);
    drawTorchGlow(s, cam, map);
    // camada borrada e escura (fora da luz)
    this.bctx.imageSmoothingEnabled = true;
    this.bctx.drawImage(this.sharp, 0, 0, this.blur.width, this.blur.height);
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = "#000"; c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    c.imageSmoothingEnabled = true;
    const night=this.survival.day.night;
    c.globalAlpha = .82 * (1-night) + LIGHT.ambientVisibility * night;
    c.drawImage(night<.05?this.sharp:this.blur, 0, 0, this.canvas.width, this.canvas.height);
    c.globalAlpha = 1;
    // camada nítida recortada pela luz
    const l = this.lctx;
    l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = "source-over";
    l.clearRect(0, 0, this.light.width, this.light.height);
    l.setTransform(d, 0, 0, d, 0, 0);
    drawLightMask(l, cam, p.x, p.y, p.angle, map, t, this.combat.lights());
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalCompositeOperation = "source-in";
    l.drawImage(this.sharp, 0, 0);
    l.globalCompositeOperation = "source-over";
    c.drawImage(this.light, 0, 0);
    c.setTransform(d, 0, 0, d, 0, 0);
    if (night>0) {c.fillStyle=`rgba(15,25,42,${night*.13})`;c.fillRect(0,0,cam.w,cam.h);}
    drawFog(c, cam, t);
    this.survival.drawEffects(c,cam,p);
    cam.x -= ox; cam.y -= oy;
    // vinheta
    const v = c.createRadialGradient(cam.w / 2, cam.h / 2, Math.min(cam.w, cam.h) * 0.35, cam.w / 2, cam.h / 2, Math.max(cam.w, cam.h) * 0.7);
    v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.7)");
    c.fillStyle = v; c.fillRect(0, 0, cam.w, cam.h);
    if (this.combat.hurt > 0) { c.fillStyle = `rgba(140,0,0,${this.combat.hurt})`; c.fillRect(0, 0, cam.w, cam.h); }
    drawStick(c, this.input.move, 110, cam.h - 100, STICK_RADIUS);
    drawStick(c, this.input.aim, cam.w - 230, cam.h - 100, STICK_RADIUS);
  }
}

function lerpAngle(a: number, b: number, k: number) {
  let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}
