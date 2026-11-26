import type { Camera } from "./camera";
import type { GameMap } from "./map";
import { PLAYER } from "./config/player";

export function drawWorld(ctx: CanvasRenderingContext2D, cam: Camera, map: GameMap, p: { x: number; y: number; angle: number; walk: number }, t: number, extra?: (ctx: CanvasRenderingContext2D) => void) {
  ctx.fillStyle = "#1c2216"; ctx.fillRect(0, 0, cam.w, cam.h);
  ctx.save(); ctx.translate(-cam.left, -cam.top);
  // limite do mapa
  ctx.strokeStyle = "#0a0c08"; ctx.lineWidth = 40; ctx.strokeRect(-20, -20, map.width + 40, map.height + 40);
  ctx.fillStyle = "#273020";
  for (const g of map.grass) if (cam.visible(g.x, g.y, g.s)) ctx.fillRect(g.x, g.y, g.s, 1.5);
  // tocha (base)
  for (const tc of map.torches) {
    if (!cam.visible(tc.x, tc.y, 20)) continue;
    ctx.fillStyle = "#3a2a1a"; ctx.beginPath(); ctx.arc(tc.x, tc.y, 7, 0, Math.PI * 2); ctx.fill();
    const f = 5 + Math.sin(t * 13) * 1.5;
    ctx.fillStyle = "#ffb347"; ctx.beginPath(); ctx.arc(tc.x, tc.y - 2, f, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff2b0"; ctx.beginPath(); ctx.arc(tc.x, tc.y - 2, f * 0.45, 0, Math.PI * 2); ctx.fill();
  }
  // pedras
  for (const o of map.obstacles) {
    if (o.kind !== "rock" || !cam.visible(o.x, o.y, o.r)) continue;
    ctx.fillStyle = "#3d3f3a"; ctx.beginPath(); ctx.ellipse(o.x, o.y, o.r, o.r * 0.8, o.seed * 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#55574f"; ctx.beginPath(); ctx.ellipse(o.x - o.r * 0.25, o.y - o.r * 0.25, o.r * 0.5, o.r * 0.35, o.seed * 6, 0, Math.PI * 2); ctx.fill();
  }
  extra?.(ctx);
  // copas das árvores (por cima)
  for (const o of map.obstacles) {
    if (o.kind !== "tree" || !cam.visible(o.x, o.y, o.r * 2)) continue;
    ctx.fillStyle = "#2b1e14"; ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.45, 0, Math.PI * 2); ctx.fill();
    const sway = Math.sin(t * 0.8 + o.seed * 10) * 2;
    ctx.fillStyle = "rgba(16,30,14,0.92)"; ctx.beginPath(); ctx.arc(o.x + sway, o.y, o.r * 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(28,46,22,0.9)"; ctx.beginPath(); ctx.arc(o.x + sway - o.r * 0.3, o.y - o.r * 0.3, o.r * 1.05, 0, Math.PI * 2); ctx.fill();
  }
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
  const g = c.getContext("2d")!, gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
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
