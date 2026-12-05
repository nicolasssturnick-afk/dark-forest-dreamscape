import { ENEMIES, HORDE, SPAWN, type EnemyDef } from "./config/enemies";
import { WEAPONS, type WeaponDef } from "./config/weapons";
import { DODGE, PLAYER, STAMINA } from "./config/player";
import { resolveCollisions, moveOnLand, inWater, inLoadedArea, chunkLoaded, biomeAt, type GameMap } from "./map";
import type { Camera } from "./camera";

export interface Enemy { def: EnemyDef; x: number; y: number; hp: number; vx: number; vy: number; flash: number; atk: number; walk: number; angle: number }
interface Projectile { x: number; y: number; vx: number; vy: number; life: number; w: WeaponDef }
interface Swing { x: number; y: number; angle: number; w: WeaponDef; t: number }
interface Wisp { x: number; y: number; t: number }

export interface PlayerState { x: number; y: number; angle: number; walk: number; health: number; stamina: number; souls: number }

export class Combat {
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  swings: Swing[] = [];
  wisps: Wisp[] = [];
  pendingHits: { at: number; w: WeaponDef; angle: number }[] = [];
  weaponIndex = 0;
  mag: Record<string, number> = {};
  reserve: Record<string, number> = {};
  reloadT = 0; reloadDur = 1;
  anim: { t: number; dur: number; prep: number; w: WeaponDef; angle: number } | null = null;
  recoil = 0; muzzle = 0; shake = 0;
  shells: { x: number; y: number; vx: number; vy: number; t: number; rot: number }[] = [];
  mags: { x: number; y: number; t: number; rot: number }[] = [];
  cooldown = 0;
  regenDelay = 0;
  exhausted = false;
  dodgeT = 0; dodgeCd = 0; iframes = 0; dodgeDx = 0; dodgeDy = 0;
  hurt = 0;
  // horda
  waiting = HORDE.total; spawnTimer = HORDE.primeiroGrupo; groupSize = HORDE.tamanhoInicial; queued = 0; killed = 0;
  time = 0;
  worldNight = 0; worldDay = 1;
  equip(id: string) { const index = WEAPONS.findIndex(w => w.id === id); if (index >= 0) { this.weaponIndex = index; this.reloadT = 0; this.anim = null; } }

  constructor() {
    for (const w of WEAPONS) if (w.tipo === "fogo") { this.mag[w.id] = w.carregador ?? 0; this.reserve[w.id] = w.municaoInicial ?? 0; }
  }
  private lastP: PlayerState | null = null;
  private lastMap: GameMap | null = null;
  startReload() {
    const w = this.weapon;
    if (w.tipo !== "fogo" || this.reloadT > 0) return;
    if ((this.mag[w.id] ?? 0) >= (w.carregador ?? 0) || (this.reserve[w.id] ?? 0) <= 0) return;
    this.reloadDur = this.reloadT = w.tempoRecarga ?? 1.2;
    if (this.lastP) this.mags.push({ x: this.lastP.x, y: this.lastP.y, t: 0, rot: this.lastP.angle });
  }
  lights() {
    const p = this.lastP; if (!p || this.muzzle <= 0) return [];
    return [{ x: p.x + Math.cos(p.angle) * 34, y: p.y + Math.sin(p.angle) * 34, r: 170 * (this.muzzle / 0.07) }];
  }

  get weapon(): WeaponDef { const weapon = WEAPONS[this.weaponIndex] ?? WEAPONS[0]; if (!weapon) throw new Error("Nenhuma arma configurada"); return weapon; }
  switchWeapon() { this.reloadT = 0; this.anim = null; this.weaponIndex = (this.weaponIndex + 1) % WEAPONS.length; this.cooldown = Math.max(this.cooldown, 0.15); }

  private spend(p: PlayerState, cost: number) {
    if (this.exhausted || p.stamina <= 0) return false;
    p.stamina = Math.max(0, p.stamina - cost);
    if (p.stamina <= 0) this.exhausted = true;
    this.regenDelay = STAMINA.atrasoRegen;
    return true;
  }

  tryAttack(p: PlayerState, map: GameMap | null = this.lastMap) {
    if(map ? inWater(map,p) : biomeAt(p.x,p.y)==="agua")return;
    const w = this.weapon;
    if (this.cooldown > 0 || this.dodgeT > 0 || this.reloadT > 0) return;
    if (w.tipo === "fogo") {
      if ((this.mag[w.id] ?? 0) <= 0) { this.startReload(); this.cooldown = 0.3; return; }
      if (!this.spend(p, w.custoEstamina)) return;
      this.mag[w.id] = (this.mag[w.id] ?? 0) - 1;
      this.recoil = 0.12; this.muzzle = 0.07; this.shake = Math.max(this.shake, 0.25);
      const pa = p.angle + Math.PI / 2;
      this.shells.push({ x: p.x + Math.cos(p.angle) * 16, y: p.y + Math.sin(p.angle) * 16, vx: Math.cos(pa) * 120 + (Math.random() - 0.5) * 40, vy: Math.sin(pa) * 120 + (Math.random() - 0.5) * 40, t: 0, rot: Math.random() * 6 });
      const s = w.velocidadeProjetil ?? 900;
      const ox = p.x + Math.cos(p.angle) * 22, oy = p.y + Math.sin(p.angle) * 22;
      this.projectiles.push({ x: ox, y: oy, vx: Math.cos(p.angle) * s, vy: Math.sin(p.angle) * s, life: w.alcance / s, w });
    } else {
      if (!this.spend(p, w.custoEstamina)) return;
      this.pendingHits.push({ at: this.time + (w.preparo ?? 0), w, angle: p.angle });
      this.anim = { t: 0, dur: (w.preparo ?? 0) + 0.2 + 0.15, prep: w.preparo ?? 0, w, angle: p.angle };
    }
    this.cooldown = w.cadencia;
  }

  tryDodge(p: PlayerState, mx: number, my: number) {
    if (this.dodgeT > 0 || this.dodgeCd > 0) return;
    if (!this.spend(p, DODGE.custo)) return;
    const m = Math.hypot(mx, my);
    const a = m > 0.15 ? Math.atan2(my, mx) : p.angle;
    this.dodgeDx = Math.cos(a); this.dodgeDy = Math.sin(a);
    this.dodgeT = DODGE.duracao; this.iframes = DODGE.invulneravel;
  }

  private damage(e: Enemy, w: WeaponDef, fromX: number, fromY: number, p: PlayerState) {
    e.hp -= w.dano; e.flash = 0.12;
    const d = Math.hypot(e.x - fromX, e.y - fromY) || 1;
    e.vx += ((e.x - fromX) / d) * w.empurrao * 3; e.vy += ((e.y - fromY) / d) * w.empurrao * 3;
    e.atk = Math.max(e.atk, 0.35);
    if (e.hp <= 0) { p.souls += e.def.almas; this.wisps.push({ x: e.x, y: e.y, t: 0 }); this.killed++; }
  }

  update(dt: number, p: PlayerState, map: GameMap, cam: Camera) {
    this.time += dt; this.lastP = p;this.lastMap=map;
    const submerged=inWater(map,p);
    this.enemies=this.enemies.filter(e=>inLoadedArea(e.x,e.y,p.x,p.y)&&chunkLoaded(map,e.x,e.y));
    this.projectiles=this.projectiles.filter(pr=>inLoadedArea(pr.x,pr.y,p.x,p.y)&&chunkLoaded(map,pr.x,pr.y));
    if(submerged){this.pendingHits=[];this.anim=null;this.recoil=0;this.muzzle=0;this.projectiles=[];this.swings=[];}
    this.recoil = Math.max(0, this.recoil - dt); this.muzzle = Math.max(0, this.muzzle - dt); this.shake = Math.max(0, this.shake - dt * 2.5);
    if (this.anim) { this.anim.t += dt; if (this.anim.t >= this.anim.dur) this.anim = null; }
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) { const w = this.weapon, need = (w.carregador ?? 0) - (this.mag[w.id] ?? 0), take = Math.min(need, this.reserve[w.id] ?? 0); this.mag[w.id] = (this.mag[w.id] ?? 0) + take; this.reserve[w.id] = (this.reserve[w.id] ?? 0) - take; }
    }
    for (const sh of this.shells) { sh.t += dt; sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.vx *= Math.exp(-6 * dt); sh.vy *= Math.exp(-6 * dt); sh.rot += dt * 10 * Math.exp(-sh.t * 3); }
    this.shells = this.shells.filter((sh) => sh.t < 2.5);
    for (const m of this.mags) m.t += dt;
    this.mags = this.mags.filter((m) => m.t < 3);
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.iframes = Math.max(0, this.iframes - dt);
    this.hurt = Math.max(0, this.hurt - dt);
    // estamina
    if (this.regenDelay > 0) this.regenDelay -= dt;
    else p.stamina = Math.min(PLAYER.maxStamina, p.stamina + STAMINA.regen * dt);
    if (this.exhausted && p.stamina >= STAMINA.minParaVoltar) this.exhausted = false;
    // esquiva
    if (this.dodgeT > 0) {
      this.dodgeT -= dt;
      moveOnLand(map, p, this.dodgeDx * DODGE.velocidade * dt, this.dodgeDy * DODGE.velocidade * dt, PLAYER.radius);
      p.walk += dt * 30;
      if (this.dodgeT <= 0) this.dodgeCd = DODGE.recarga;
    }
    // golpes corpo a corpo
    for (let i = this.pendingHits.length - 1; i >= 0; i--) {
      const h = this.pendingHits[i]; if (!h) continue;
      if (this.time < h.at) continue;
      this.pendingHits.splice(i, 1);
      const half = ((h.w.arco ?? 90) * Math.PI) / 360;
      this.swings.push({ x: p.x, y: p.y, angle: h.angle, w: h.w, t: 0 });
      for (const e of this.enemies) {
        if (e.hp <= 0 || inWater(map,e)) continue;
        const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
        if (d > h.w.alcance + e.def.raio) continue;
        if (d > e.def.raio + PLAYER.radius && Math.abs(angDiff(Math.atan2(dy, dx), h.angle)) > half) continue;
        this.damage(e, h.w, p.x, p.y, p);
      }
    }
    for (const s of this.swings) s.t += dt;
    this.swings = this.swings.filter((s) => s.t < 0.18);
    // projéteis
    for (const pr of this.projectiles) {
      pr.life -= dt; pr.x += pr.vx * dt; pr.y += pr.vy * dt;
      if(inWater(map,pr)||!chunkLoaded(map,pr.x,pr.y)){pr.life=0;continue;}
      for (const o of map.obstacles) {
        if (o.hits <= 0 || o.resource === "graveto" || o.resource === "arbusto") continue;
        const cr = o.kind === "tree" ? o.r * 0.45 : o.r;
        if (Math.abs(pr.x - o.x) < cr && Math.hypot(pr.x - o.x, pr.y - o.y) < cr) { pr.life = 0; break; }
      }
      if (pr.life <= 0) continue;
      for (const e of this.enemies) {
        if (e.hp > 0 && !inWater(map,e) && !submerged && Math.hypot(e.x - pr.x, e.y - pr.y) < e.def.raio + 3) { this.damage(e, pr.w, pr.x - pr.vx * 0.01, pr.y - pr.vy * 0.01, p); pr.life = 0; break; }
      }
    }
    this.projectiles = this.projectiles.filter((pr) => pr.life > 0);
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    for (const w of this.wisps) w.t += dt;
    this.wisps = this.wisps.filter((w) => w.t < 1.2);
    this.updateHorde(dt, p, map, cam);
    this.updateEnemies(dt, p, map);
  }

  private updateHorde(dt: number, p: PlayerState, map: GameMap, cam: Camera) {
    this.enemies = this.enemies.filter(e => Math.hypot(e.x-p.x,e.y-p.y)<SPAWN.distanciaSumir);
    this.spawnTimer -= dt;
    const night=this.worldNight>.5;
    const limit=Math.min(SPAWN.maxAtivos,night?SPAWN.noite.base+(this.worldDay-1)*SPAWN.noite.porNoite:SPAWN.dia.maxVivos);
    if(this.spawnTimer>0 || this.enemies.length>=limit)return;
    this.spawnTimer=night?SPAWN.noite.intervalo:SPAWN.dia.intervalo;
    const def=ENEMIES[SPAWN.inimigo];if(!def)return;
    const count=night?Math.min(SPAWN.noite.grupoMax,limit-this.enemies.length):1;
    const dist=Math.hypot(cam.w,cam.h)/2+100;
    for(let i=0;i<count;i++) {
      for(let attempt=0;attempt<16;attempt++) {
        const angle=Math.random()*Math.PI*2,x=p.x+Math.cos(angle)*dist,y=p.y+Math.sin(angle)*dist;
        if(!chunkLoaded(map,x,y)||!inLoadedArea(x,y,p.x,p.y))continue;
        const enemy:Enemy={def,x,y,hp:def.vida,vx:0,vy:0,flash:0,atk:.5,walk:Math.random()*6,angle:0};
        resolveCollisions(map,enemy,def.raio);this.enemies.push(enemy);break;
      }
    }
  }

  private updateEnemies(dt: number, p: PlayerState, map: GameMap) {
    const es = this.enemies;
    for (const e of es) {
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
      e.angle = Math.atan2(dy, dx);
      e.flash = Math.max(0, e.flash - dt);
      e.atk = Math.max(0, e.atk - dt);
      const wob = Math.sin(this.time * 2 + e.walk) * 0.3;
      let mx = 0, my = 0;
      if (d > e.def.alcanceAtaque) { mx = Math.cos(e.angle + wob) * e.def.velocidade; my = Math.sin(e.angle + wob) * e.def.velocidade; e.walk += dt * 6 * (inWater(map,e)?0.5:1); }
      else if (e.atk <= 0 && !inWater(map,e) && !inWater(map,p)) {
        e.atk = e.def.intervaloAtaque;
        if (this.iframes <= 0 && p.health > 0) {
          p.health = Math.max(0, p.health - e.def.dano); this.hurt = 0.35; this.shake = Math.max(this.shake, 0.5);
          p.x += (dx / d) * 10; p.y += (dy / d) * 10; this.iframes = 0.15;
        }
      }
      const kf = Math.exp(-10 * dt);
      moveOnLand(map, e, (mx + e.vx) * dt, (my + e.vy) * dt, e.def.raio);
      e.vx *= kf; e.vy *= kf;
    }
    // separação simples
    for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
      const a = es[i], b = es[j]; if (!a || !b) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = a.def.raio + b.def.raio;
      if (d < min && d > 0.01) { const k = (min - d) / 2 / d; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; }
    }
    for (const e of es) {
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy), min = e.def.raio + PLAYER.radius;
      if (d < min && d > 0.01) { e.x = p.x + (dx / d) * min; e.y = p.y + (dy / d) * min; }
      resolveCollisions(map, e, e.def.raio);
    }
  }

  /** desenha em coordenadas de mundo */
  draw(ctx: CanvasRenderingContext2D, cam: Camera, enemy?: Enemy, effectsOnly = false) {
    for (const e of effectsOnly ? [] : enemy ? [enemy] : this.enemies) {
      if (!cam.visible(e.x, e.y, 30)) continue;
      const r = e.def.raio;
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.angle);
      const sw = Math.sin(e.walk) * 4, lunge = e.atk > e.def.intervaloAtaque - 0.2 ? 6 : 0;
      ctx.fillStyle = e.flash > 0 ? "#f2e6d0" : e.def.corPele;
      ctx.beginPath(); ctx.ellipse(r * 0.7 + sw + lunge, -r * 0.6, 7, 3.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(r * 0.7 - sw + lunge, r * 0.6, 7, 3.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = e.flash > 0 ? "#ffffff" : e.def.corRoupa;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.7, r, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = e.flash > 0 ? "#ffffff" : e.def.corPele;
      ctx.beginPath(); ctx.arc(2, 0, r * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#7a1010"; ctx.fillRect(r * 0.3, -3, 2, 2); ctx.fillRect(r * 0.3, 1, 2, 2);
      ctx.restore();
    }
    if (enemy) return;
    for (const s of this.swings) {
      const half = ((s.w.arco ?? 90) * Math.PI) / 360, k = 1 - s.t / 0.18;
      ctx.strokeStyle = `rgba(230,225,210,${0.45 * k})`; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.w.alcance * 0.85, s.angle - half, s.angle + half); ctx.stroke();
    }
    ctx.fillStyle = "#ffe9a8";
    for (const pr of this.projectiles) { ctx.beginPath(); ctx.arc(pr.x, pr.y, 2.5, 0, Math.PI * 2); ctx.fill(); }
    for (const w of this.wisps) {
      const k = w.t / 1.2;
      ctx.fillStyle = `rgba(170,220,255,${0.8 * (1 - k)})`;
      ctx.beginPath(); ctx.arc(w.x + Math.sin(w.t * 8) * 5, w.y - k * 50, 5 * (1 - k) + 2, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawWeapon(ctx: CanvasRenderingContext2D, p: PlayerState, moving: number, layer: "under" | "over") {
    const w = this.weapon, r = PLAYER.radius;
    ctx.save(); ctx.translate(p.x, p.y);
    if (layer === "under") {
      // cápsulas e pentes no chão
      ctx.restore();
      ctx.fillStyle = "#c9a24a";
      for (const sh of this.shells) { ctx.save(); ctx.translate(sh.x, sh.y); ctx.rotate(sh.rot); ctx.fillRect(-2, -1, 4, 2); ctx.restore(); }
      ctx.fillStyle = "#2a2a2a";
      for (const m of this.mags) { const k = Math.min(1, m.t * 4); ctx.save(); ctx.translate(m.x + Math.cos(m.rot + 2) * 12 * k, m.y + Math.sin(m.rot + 2) * 12 * k); ctx.rotate(m.rot + k * 2); ctx.fillRect(-3, -2, 6, 4); ctx.restore(); }
      return;
    }
    const body = p.angle;
    if (w.tipo === "fogo") {
      ctx.rotate(body);
      const rec = this.recoil > 0 ? (this.recoil / 0.12) * 5 : 0;
      let tilt = 0, drop = 0;
      if (this.reloadT > 0) { const k = 1 - this.reloadT / this.reloadDur; tilt = Math.sin(k * Math.PI) * 0.7; drop = Math.sin(k * Math.PI) * 4; }
      ctx.rotate(tilt - (this.recoil / 0.12) * 0.12);
      const hx = r * 1.05 - rec, hy = r * 0.25 + drop;
      ctx.strokeStyle = "#6b5d48"; ctx.lineWidth = 5; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, r * 0.7); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.fillStyle = "#222"; ctx.fillRect(hx - 2, hy - 2.5, 13, 5);
      ctx.fillStyle = w.cor; ctx.fillRect(hx + 8, hy - 1, 3, 2);
      if (this.reloadT > 0) { // mão trazendo pente novo
        const k = 1 - this.reloadT / this.reloadDur, mx = r * 0.2 + k * (hx - r * 0.2), my = -r * 0.8 + k * (hy + r * 0.8);
        ctx.fillStyle = "#2a2a2a"; ctx.fillRect(mx - 2, my - 3, 4, 6);
      }
      if (this.muzzle > 0) {
        const k = this.muzzle / 0.07, fx = hx + 12;
        ctx.fillStyle = `rgba(255,200,90,${k})`;
        ctx.beginPath(); ctx.moveTo(fx, hy - 5 * k); ctx.lineTo(fx + 22 * k + Math.random() * 6, hy); ctx.lineTo(fx, hy + 5 * k); ctx.closePath(); ctx.fill();
        ctx.fillStyle = `rgba(255,250,210,${k})`; ctx.beginPath(); ctx.arc(fx + 2, hy, 4 * k, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore(); return;
    }
    // armas de mão: posição angular da arma relativa ao corpo
    const half = ((w.arco ?? 90) * Math.PI) / 360;
    let off = 0.9 + Math.sin(p.walk) * 0.15 * moving; // repouso: arma ao lado
    let reach = 1;
    const a = this.anim;
    if (a) {
      if (a.t < a.prep) { const k = a.t / Math.max(0.001, a.prep); off = 0.9 + (half + 0.3 - 0.9) * easeOut(k); reach = 1 - 0.15 * k; }
      else if (a.t < a.prep + 0.2) { const k = (a.t - a.prep) / 0.2; off = (half + 0.3) - (2 * half + 0.3) * easeOut(k); reach = 1.15; }
      else { const k = (a.t - a.prep - 0.2) / 0.15; off = -half + (0.9 + half) * k; }
    }
    ctx.rotate((a ? a.angle : body) + off);
    const len = (w.id === "machado_lenhador" ? 34 : 38) * reach;
    ctx.strokeStyle = "#6b5d48"; ctx.lineWidth = 5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-r * 0.2, 0); ctx.lineTo(r * 0.95, 0); ctx.stroke();
    if (w.id === "machado_lenhador") {
      ctx.fillStyle = "#6e4c2a"; ctx.fillRect(r * 0.8, -1.5, len, 3);
      ctx.fillStyle = "#8b8f92"; ctx.beginPath(); ctx.moveTo(r * 0.8 + len - 8, -1.5); ctx.lineTo(r * 0.8 + len + 2, -9); ctx.lineTo(r * 0.8 + len + 4, 4); ctx.lineTo(r * 0.8 + len - 6, 1.5); ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = "#3a2a1a"; ctx.fillRect(r * 0.8, -4, 3, 8);
      ctx.fillStyle = w.cor; ctx.beginPath(); ctx.moveTo(r * 0.8 + 3, -1.6); ctx.lineTo(r * 0.8 + len, 0); ctx.lineTo(r * 0.8 + 3, 1.6); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function easeOut(k: number) { return 1 - (1 - k) * (1 - k); }
function angDiff(a: number, b: number) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
