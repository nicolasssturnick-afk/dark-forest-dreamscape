import { ENEMIES, HORDE, type EnemyDef } from "./config/enemies";
import { WEAPONS, type WeaponDef } from "./config/weapons";
import { DODGE, PLAYER, STAMINA } from "./config/player";
import { resolveCollisions, type GameMap } from "./map";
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
  ammo: Record<string, number> = {};
  cooldown = 0;
  regenDelay = 0;
  exhausted = false;
  dodgeT = 0; dodgeCd = 0; iframes = 0; dodgeDx = 0; dodgeDy = 0;
  hurt = 0;
  // horda
  waiting = HORDE.total; spawnTimer = HORDE.primeiroGrupo; groupSize = HORDE.tamanhoInicial; queued = 0; killed = 0;
  time = 0;

  constructor() { for (const w of WEAPONS) if (w.tipo === "fogo") this.ammo[w.id] = w.municaoInicial ?? 0; }

  get weapon() { return WEAPONS[this.weaponIndex]!; }
  switchWeapon() { this.weaponIndex = (this.weaponIndex + 1) % WEAPONS.length; this.cooldown = Math.max(this.cooldown, 0.15); }

  private spend(p: PlayerState, cost: number) {
    if (this.exhausted || p.stamina <= 0) return false;
    p.stamina = Math.max(0, p.stamina - cost);
    if (p.stamina <= 0) this.exhausted = true;
    this.regenDelay = STAMINA.atrasoRegen;
    return true;
  }

  tryAttack(p: PlayerState) {
    const w = this.weapon;
    if (this.cooldown > 0 || this.dodgeT > 0) return;
    if (w.tipo === "fogo") {
      if ((this.ammo[w.id] ?? 0) <= 0) { this.cooldown = 0.3; return; }
      if (!this.spend(p, w.custoEstamina)) return;
      this.ammo[w.id] = (this.ammo[w.id] ?? 0) - 1;
      const s = w.velocidadeProjetil ?? 900;
      const ox = p.x + Math.cos(p.angle) * 22, oy = p.y + Math.sin(p.angle) * 22;
      this.projectiles.push({ x: ox, y: oy, vx: Math.cos(p.angle) * s, vy: Math.sin(p.angle) * s, life: w.alcance / s, w });
    } else {
      if (!this.spend(p, w.custoEstamina)) return;
      this.pendingHits.push({ at: this.time + (w.preparo ?? 0), w, angle: p.angle });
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
    this.time += dt;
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
      p.x += this.dodgeDx * DODGE.velocidade * dt; p.y += this.dodgeDy * DODGE.velocidade * dt;
      p.walk += dt * 30;
      if (this.dodgeT <= 0) this.dodgeCd = DODGE.recarga;
    }
    // golpes corpo a corpo
    for (let i = this.pendingHits.length - 1; i >= 0; i--) {
      const h = this.pendingHits[i]!;
      if (this.time < h.at) continue;
      this.pendingHits.splice(i, 1);
      const half = ((h.w.arco ?? 90) * Math.PI) / 360;
      this.swings.push({ x: p.x, y: p.y, angle: h.angle, w: h.w, t: 0 });
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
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
      for (const o of map.obstacles) {
        const cr = o.kind === "tree" ? o.r * 0.45 : o.r;
        if (Math.abs(pr.x - o.x) < cr && Math.hypot(pr.x - o.x, pr.y - o.y) < cr) { pr.life = 0; break; }
      }
      if (pr.life <= 0) continue;
      for (const e of this.enemies) {
        if (e.hp > 0 && Math.hypot(e.x - pr.x, e.y - pr.y) < e.def.raio + 3) { this.damage(e, pr.w, pr.x - pr.vx * 0.01, pr.y - pr.vy * 0.01, p); pr.life = 0; break; }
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
    if (this.waiting > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const n = Math.min(this.groupSize, this.waiting);
        this.waiting -= n; this.queued += n;
        this.groupSize = Math.min(HORDE.tamanhoMax, this.groupSize + 1);
        this.spawnTimer = HORDE.intervaloGrupo;
      }
    }
    // entra na tela só quando houver vaga (limite invisível)
    if (this.queued > 0 && this.enemies.length < HORDE.maxAtivos) {
      const def = ENEMIES[HORDE.inimigo]!;
      const base = Math.random() * Math.PI * 2;
      const slots = Math.min(this.queued, HORDE.maxAtivos - this.enemies.length);
      const dist = Math.hypot(cam.w, cam.h) / 2 + 80;
      for (let i = 0; i < slots; i++) {
        const a = base + (Math.random() - 0.5) * 0.8;
        const e: Enemy = { def, x: p.x + Math.cos(a) * (dist + Math.random() * 60), y: p.y + Math.sin(a) * (dist + Math.random() * 60), hp: def.vida, vx: 0, vy: 0, flash: 0, atk: 0.5, walk: Math.random() * 6, angle: 0 };
        resolveCollisions(map, e, def.raio);
        this.enemies.push(e);
      }
      this.queued -= slots;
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
      if (d > e.def.alcanceAtaque) { mx = Math.cos(e.angle + wob) * e.def.velocidade; my = Math.sin(e.angle + wob) * e.def.velocidade; e.walk += dt * 6; }
      else if (e.atk <= 0) {
        e.atk = e.def.intervaloAtaque;
        if (this.iframes <= 0 && p.health > 0) { p.health = Math.max(0, p.health - e.def.dano); this.hurt = 0.35; }
      }
      const kf = Math.exp(-10 * dt);
      e.x += (mx + e.vx) * dt; e.y += (my + e.vy) * dt;
      e.vx *= kf; e.vy *= kf;
    }
    // separação simples
    for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
      const a = es[i]!, b = es[j]!, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = a.def.raio + b.def.raio;
      if (d < min && d > 0.01) { const k = (min - d) / 2 / d; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; }
    }
    for (const e of es) {
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy), min = e.def.raio + PLAYER.radius;
      if (d < min && d > 0.01) { e.x = p.x + (dx / d) * min; e.y = p.y + (dy / d) * min; }
      resolveCollisions(map, e, e.def.raio);
    }
  }

  /** desenha em coordenadas de mundo */
  draw(ctx: CanvasRenderingContext2D, cam: Camera) {
    for (const e of this.enemies) {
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

  drawWeapon(ctx: CanvasRenderingContext2D, p: PlayerState) {
    const w = this.weapon, r = PLAYER.radius;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
    ctx.fillStyle = w.cor;
    if (w.tipo === "fogo") ctx.fillRect(r * 1.1, -r * 0.1, 10, 4);
    else if (w.id === "machado_lenhador") { ctx.fillRect(r * 0.3, -r * 0.75, 18, 3); ctx.fillStyle = "#8b8f92"; ctx.fillRect(r * 0.3 + 14, -r * 0.75 - 4, 6, 10); }
    else ctx.fillRect(r * 0.3, -r * 0.7, 26, 2.5);
    ctx.restore();
  }
}

function angDiff(a: number, b: number) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
