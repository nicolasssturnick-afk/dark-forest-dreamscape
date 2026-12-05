import { Camera } from "./camera";
import { TouchInput, STICK_RADIUS } from "./input";
import { createTestMap, resolveCollisions, streamChunks, moveOnLand, reveal, chunkLoaded, inWater } from "./map";
import { WorldRenderer, drawStick } from "./render";
import { PLAYER } from "./config/player";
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
  private renderer: WorldRenderer;
  private overlayCtx: CanvasRenderingContext2D;
  private cam = new Camera();
  private map = createTestMap();
  input: TouchInput;
  player = { x: 0, y: 0, angle: 0, walk: 0, health: PLAYER.maxHealth, stamina: PLAYER.maxStamina, souls: 0 };
  combat = new Combat();
  survival = new Survival();
  saved = false;
  hasSave = false;
  private saveT = 0;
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

  constructor(private canvas: HTMLCanvasElement, private overlay: HTMLCanvasElement) {
    this.renderer = new WorldRenderer(canvas);
    this.overlayCtx = context2d(overlay);
    this.input = new TouchInput(canvas);
    this.reset();
    this.resize(); window.addEventListener("resize", this.resize);
    this.hasSave = loadGame() !== null; this.paused = this.hasSave;
    window.addEventListener("pagehide", this.save);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.raf = requestAnimationFrame(this.loop);
    const engine=this;
    if(import.meta.env.DEV) Object.assign(window, {__game: {
      get state(){return {player:{...engine.player},water:inWater(engine.worldMap,engine.player),chunks:engine.worldMap.chunks.size,health:engine.player.health,enemies:engine.combat.enemies.length};},
      moveTo:(x:number,y:number)=>{this.player.x=x;this.player.y=y;this.cam.snap(x,y);},
      sim:(seconds:number)=>{for(let left=seconds;left>0;left-=1/60)this.update(Math.min(left,1/60));},
      findWater:()=>{const p=this.player;for(let dx=-2000;dx<=2000;dx+=32)for(let dy=-2000;dy<=2000;dy+=32)if(this.map.biome(p.x+dx,p.y+dy)==='agua')return {x:p.x+dx,y:p.y+dy};return null;},
    }});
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
    this.map.chunks.clear();this.cam.snap(this.player.x,this.player.y);streamChunks(this.map,this.player.x,this.player.y,this.cam.w,this.cam.h,this.survival.day.day);
  }
  get worldMap() { return this.map; }
  reset() {
    this.player = { x: WORLD.spawn, y: WORLD.spawn, angle: 0, walk: 0, health: PLAYER.maxHealth, stamina: PLAYER.maxStamina, souls: 0 };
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
  destroy() { cancelAnimationFrame(this.raf); window.removeEventListener("resize", this.resize); this.input.destroy(); window.removeEventListener("pagehide",this.save);document.removeEventListener("visibilitychange",this.onVisibility);this.renderer.dispose(); }

  private resize = () => {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight), d = this.dpr;
    this.renderer.resize(w, h, d);
    this.overlay.width = Math.round(w * d); this.overlay.height = Math.round(h * d);
    this.canvas.style.width = w + "px"; this.canvas.style.height = h + "px";
    this.overlay.style.width = w + "px"; this.overlay.style.height = h + "px";
    this.cam.w = w; this.cam.h = h; this.cam.resizeView(w, h);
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
    streamChunks(this.map,p.x,p.y,this.cam.w,this.cam.h,this.survival.day.day);reveal(this.map,p.x,p.y);
    const oldX=p.x,oldY=p.y;
    if (this.combat.dodgeT <= 0) moveOnLand(this.map,p,mv.x*PLAYER.speed*dt,mv.y*PLAYER.speed*dt,PLAYER.radius);
    resolveCollisions(this.map, p, PLAYER.radius);
    const mm = Math.hypot(mv.x, mv.y);
    p.walk += mm * dt * 12 * (inWater(this.map,p) ? 0.5 : 1);
    this.moving = this.combat.dodgeT > 0 ? 1 : Math.min(1, mm);
    const a = this.input.aim;
    if (a.active && Math.hypot(a.dx, a.dy) > 0.2) p.angle = lerpAngle(p.angle, Math.atan2(a.dy, a.dx), 1 - Math.exp(-18 * dt));
    else if (mm > 0.15) p.angle = lerpAngle(p.angle, Math.atan2(mv.y, mv.x), 1 - Math.exp(-14 * dt));
    this.survival.held = k.has("e") || this.survival.held;
    if (this.attackHeld && !this.survival.held) this.combat.tryAttack(p,this.map);
    if (k.has(" ")) this.attackHeld = false;
    this.survival.update(dt,this.map,p,this.combat);
    this.combat.worldDay=this.survival.day.day;this.combat.worldNight=this.survival.day.night;
    this.combat.update(dt, p, this.map, this.cam);
    resolveCollisions(this.map, p, PLAYER.radius);
    if (!chunkLoaded(this.map,p.x,p.y)) {p.x=oldX;p.y=oldY;}
    if (p.health <= 0) { this.dead = true; this.attackHeld = false; this.onHud?.(this.hud()); }
    this.cam.follow(p.x + Math.cos(p.angle) * 40, p.y + Math.sin(p.angle) * 40, dt);
  }

  private draw() {
    const d = this.dpr, { cam, map, player: p, t } = this;
    const shk = this.combat.shake, ox = (Math.random() - 0.5) * shk * 14, oy = (Math.random() - 0.5) * shk * 14;
    this.renderer.render(map, cam, p, this.combat, this.survival, this.moving, t, ox, oy);
    const c = this.overlayCtx;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.overlay.width, this.overlay.height);
    c.setTransform(d, 0, 0, d, 0, 0);
    const v = c.createRadialGradient(cam.w / 2, cam.h / 2, Math.min(cam.w, cam.h) * 0.35, cam.w / 2, cam.h / 2, Math.max(cam.w, cam.h) * 0.7);
    v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.58)");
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
