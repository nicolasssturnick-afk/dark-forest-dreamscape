import type { Camera } from "./camera";
import { biomeAt, quarryBlend, type GameMap, type Chunk } from "./map";
import { WORLD } from "./config/world";
import { EFFECTS } from "./config/animations";
import { hash2 } from "./noise";
import { drawSprite, spriteImage } from "./sprites";
import { PLAYER } from "./config/player";

const terrainCache = new Map<string, HTMLCanvasElement>();
function terrainChunk(chunk: Chunk) {
  const key = chunk.key;
  const ready = ['forest', 'quarry', 'water'].every(id => spriteImage(id));
  const cached = terrainCache.get(key); if (cached && ready) return cached;
  if (!ready) return null;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = WORLD.chunkSize;
  const ctx = canvas.getContext('2d'); if (!ctx) return null;
  const forest = spriteImage('forest'), alternate = spriteImage('forest_alt'), quarry = spriteImage('quarry'), water = spriteImage('water');
  if (!forest || !quarry || !water) return null;
  const tile = 64;
  for (let x = 0; x < WORLD.chunkSize; x += tile) for (let y = 0; y < WORLD.chunkSize; y += tile) {
    const wx = chunk.x + x, wy = chunk.y + y;
    const base = hash2(WORLD.seed, wx, wy) > .5 && alternate ? alternate : forest;
    ctx.drawImage(base, (wx % 256), (wy % 256), tile, tile, x, y, tile, tile);
    ctx.globalAlpha = quarryBlend(wx + 32, wy + 32);
    ctx.drawImage(quarry, wx % 256, wy % 256, tile, tile, x, y, tile, tile); ctx.globalAlpha = 1;
    if (biomeAt(wx + 32, wy + 32) === 'agua') ctx.drawImage(water, wx % 256, wy % 256, tile, tile, x, y, tile, tile);
  }
  // Blend a narrow wet shoreline rather than leaving sharp terrain squares.
  for (let x = 0; x < WORLD.chunkSize; x += 32) for (let y = 0; y < WORLD.chunkSize; y += 32) {
    const wx = chunk.x + x, wy = chunk.y + y;
    if (biomeAt(wx + 16, wy + 16) !== 'agua') continue;
    const gradient = ctx.createRadialGradient(x + 16, y + 16, 8, x + 16, y + 16, 40);
    gradient.addColorStop(0, 'rgba(12,28,29,.45)'); gradient.addColorStop(1, 'rgba(12,28,29,0)'); ctx.fillStyle = gradient; ctx.fillRect(x - 24,y - 24,80,80);
  }
  terrainCache.set(key, canvas); return canvas;
}
export interface DrawActor { y: number; draw: (ctx: CanvasRenderingContext2D) => void }
export function drawWorld(ctx: CanvasRenderingContext2D, cam: Camera, map: GameMap, p: { x: number; y: number; angle: number; walk: number }, t: number, actors: DrawActor[] = []) {
  ctx.fillStyle = '#1c2216'; ctx.fillRect(0, 0, cam.w, cam.h);
  ctx.save(); ctx.translate(-cam.left, -cam.top);
  for (const key of terrainCache.keys()) if (!map.chunks.has(key)) terrainCache.delete(key);
  for (const chunk of map.chunks.values()) {
    const canvas = terrainChunk(chunk); if (canvas) ctx.drawImage(canvas,chunk.x,chunk.y);
    else { ctx.fillStyle = '#ff00ff'; ctx.fillRect(chunk.x,chunk.y,WORLD.chunkSize,WORLD.chunkSize); ctx.fillStyle = '#000'; ctx.font='14px monospace';ctx.fillText('forest.png / quarry.png / water.png',chunk.x+12,chunk.y+30); }
  }
  // Texture-based flowing water, clipped to passability cells.
  const water = spriteImage('water');
  if (water) {
    ctx.globalAlpha = .16;
    for (let x=Math.floor(cam.left/64)*64;x<cam.left+cam.w;x+=64) for(let y=Math.floor(cam.top/64)*64;y<cam.top+cam.h;y+=64) {
      if (biomeAt(x+32,y+32)==='agua') ctx.drawImage(water, ((x+t*5)%160+160)%160,((y+t*3)%160+160)%160,64,64,x,y,64,64);
    }
    ctx.globalAlpha = 1;
  }
  for (const g of map.grass) if (cam.visible(g.x,g.y,70)) {
    ctx.save();ctx.translate(g.x,g.y);ctx.rotate(Math.sin(t*.8+g.x)*.025);drawSprite(ctx,g.sprite,0,0,g.s);ctx.restore();
  }
  const sorted: DrawActor[] = [...actors];
  for (const o of map.obstacles) {
    if (!cam.visible(o.x,o.y,240)) continue;
    sorted.push({ y:o.y, draw:c=>{
      c.save();c.translate(o.x,o.y);
      const exhausted=o.hits<=0;
      if (exhausted && o.kind==='tree' && o.fall<EFFECTS.tombar) {c.globalAlpha=1-o.fall/EFFECTS.tombar;c.rotate(o.fall/EFFECTS.tombar*1.5);drawSprite(c,o.sprite,0,0);c.globalAlpha=1;}
      const id=exhausted?(o.kind==='tree'?'stump':o.resource==='graveto'||o.resource==='arbusto'?'leaves':'rubble'):o.sprite;
      c.rotate(Math.sin(t*1.4+o.seed*6)*.012+(o.flash>0?Math.sin(o.flash*90)*.07:0));
      if(o.flash>0)c.filter='brightness(1.8)';drawSprite(c,id,0,0);c.restore();
    }});
  }
  for(const chest of map.chests) if(cam.visible(chest.x,chest.y,90)) sorted.push({y:chest.y,draw:c=>{
    drawSprite(c,'chest',chest.x,chest.y);
    if(chest.open>0){c.save();c.globalAlpha=chest.open;drawSprite(c,'chest_open',chest.x,chest.y);c.restore();}
  }});
  for(const torch of map.torches) if(cam.visible(torch.x,torch.y,110)) sorted.push({y:torch.y,draw:c=>{c.save();c.translate(torch.x,torch.y);c.scale(1,1+Math.sin(t*11)*.015);drawSprite(c,'torch',0,0);c.restore();}});
  sorted.sort((a,b)=>a.y-b.y);for(const actor of sorted)actor.draw(ctx);
  ctx.restore();
}

export function drawPlayer(ctx: CanvasRenderingContext2D, p: { x: number; y: number; angle: number; walk: number }, moving: number, hurt: number) {
  const r = PLAYER.radius;
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle + Math.sin(p.walk) * 0.07 * moving);
  const sw = Math.sin(p.walk) * 6 * moving;
  ctx.fillStyle = "#1b1b1b";
  ctx.beginPath(); ctx.ellipse(sw, -r * 0.5, 5.5, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-sw, r * 0.5, 5.5, 4, 0, 0, Math.PI * 2); ctx.fill();
  const bob = 1 + Math.abs(Math.sin(p.walk)) * 0.05 * moving;
  const red = hurt > 0.15;
  ctx.fillStyle = red ? "#8a2a22" : "#4a4236"; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.75 * bob, r, 0, 0, Math.PI * 2); ctx.fill();
  // mão esquerda com lanterna
  ctx.fillStyle = "#6b5d48"; ctx.beginPath(); ctx.arc(r * 0.55 - sw * 0.3, -r * 0.75, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#c9c2a0"; ctx.fillRect(r * 0.6 - sw * 0.3, -r * 0.85, 7, 3);
  ctx.fillStyle = red ? "#b04030" : "#2d261f"; ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

let fogBlob: HTMLCanvasElement | null = null;
function getFogBlob() {
  if (fogBlob) return fogBlob;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"); if (!g) return c;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(150,160,150,0.05)"); gr.addColorStop(1, "rgba(150,160,150,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return (fogBlob = c);
}
/** névoa presa ao mundo (não segue o jogador), bordas suaves */
export function drawFog(ctx: CanvasRenderingContext2D, cam: Camera, t: number) {
  const blob = getFogBlob(), cell = 260, drift = t * 12;
  const x0 = Math.floor((cam.left - drift) / cell) - 1, y0 = Math.floor(cam.top / cell) - 1;
  for (let gx = x0; gx < x0 + cam.w / cell + 3; gx++) for (let gy = y0; gy < y0 + cam.h / cell + 3; gy++) {
    const h = Math.abs(Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1;
    if (h < 0.4) continue;
    const size = 300 + h * 260;
    const x = gx * cell + drift + h * 120 - cam.left, y = gy * cell + Math.sin(t * 0.3 + h * 6) * 20 - cam.top;
    ctx.drawImage(blob, x - size / 2, y - size / 2, size, size);
  }
}

export function drawStick(ctx: CanvasRenderingContext2D, s: { active: boolean; ox: number; oy: number; dx: number; dy: number }, fx: number, fy: number, R: number) {
  const ox = s.active ? s.ox : fx, oy = s.active ? s.oy : fy;
  ctx.strokeStyle = "rgba(220,210,190,0.25)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(ox, oy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = s.active ? "rgba(220,210,190,0.35)" : "rgba(220,210,190,0.15)";
  ctx.beginPath(); ctx.arc(ox + s.dx * R, oy + s.dy * R, R * 0.42, 0, Math.PI * 2); ctx.fill();
}
