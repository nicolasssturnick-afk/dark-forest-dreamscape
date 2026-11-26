import { LIGHT } from "./config/player";
import type { Camera } from "./camera";
import type { GameMap } from "./map";

/** Pinta a máscara de luz (branco = visível) em coordenadas de tela. */
export function drawLightMask(ctx: CanvasRenderingContext2D, cam: Camera, px: number, py: number, angle: number, map: GameMap, t: number, extra: { x: number; y: number; r: number }[] = []) {
  const sx = px - cam.left, sy = py - cam.top;
  const R = LIGHT.flashlightRange, half = LIGHT.flashlightAngle / 2;
  const g = ctx.createRadialGradient(sx, sy, 10, sx, sy, R);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.7, "rgba(255,255,255,0.9)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, R, angle - half, angle + half); ctx.closePath(); ctx.fill();
  // aura em volta do jogador
  const a = ctx.createRadialGradient(sx, sy, 0, sx, sy, LIGHT.playerAura);
  a.addColorStop(0, "rgba(255,255,255,0.9)"); a.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = a; ctx.beginPath(); ctx.arc(sx, sy, LIGHT.playerAura, 0, Math.PI * 2); ctx.fill();
  for (const e of extra) {
    const x = e.x - cam.left, y = e.y - cam.top, g2 = ctx.createRadialGradient(x, y, 0, x, y, e.r);
    g2.addColorStop(0, "rgba(255,255,255,1)"); g2.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(x, y, e.r, 0, Math.PI * 2); ctx.fill();
  }
  for (const tc of map.torches) {
    if (!cam.visible(tc.x, tc.y, tc.radius)) continue;
    const flick = tc.radius * (0.94 + 0.06 * Math.sin(t * 11) * Math.sin(t * 7.3));
    const x = tc.x - cam.left, y = tc.y - cam.top;
    const tg = ctx.createRadialGradient(x, y, 0, x, y, flick);
    tg.addColorStop(0, "rgba(255,255,255,1)"); tg.addColorStop(0.5, "rgba(255,255,255,0.7)"); tg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(x, y, flick, 0, Math.PI * 2); ctx.fill();
  }
}

/** Brilho quente das tochas sobre a cena. */
export function drawTorchGlow(ctx: CanvasRenderingContext2D, cam: Camera, map: GameMap) {
  ctx.globalCompositeOperation = "lighter";
  for (const tc of map.torches) {
    if (!cam.visible(tc.x, tc.y, tc.radius)) continue;
    const x = tc.x - cam.left, y = tc.y - cam.top;
    const g = ctx.createRadialGradient(x, y, 0, x, y, tc.radius);
    g.addColorStop(0, "rgba(255,140,40,0.35)"); g.addColorStop(1, "rgba(255,90,20,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, tc.radius, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
}
