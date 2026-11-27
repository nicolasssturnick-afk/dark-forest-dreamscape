import { MANIFEST } from './config/manifest';
const images = new Map<string, HTMLImageElement>();
export function spriteImage(id: string) {
  const def = MANIFEST[id]; if (!def) return null;
  let image = images.get(id);
  if (!image) { image = new Image(); image.src = def.url; images.set(id, image); }
  return image.complete && image.naturalWidth > 0 ? image : null;
}
export function drawSprite(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, scale = 1) {
  const def = MANIFEST[id], image = spriteImage(id);
  if (!def || !image) {
    ctx.save(); ctx.fillStyle = '#ff00ff'; ctx.fillRect(x - 25, y - 30, 50, 30);
    ctx.fillStyle = '#000'; ctx.font = '10px monospace'; ctx.fillText(def?.arquivo ?? `${id}.png`, x - 25, y - 15); ctx.restore(); return;
  }
  const [w, h] = def.tamanho;
  ctx.drawImage(image, x - w * scale * def.ancora[0], y - h * scale * def.ancora[1], w * scale, h * scale);
}
export function missingImages() { return Object.values(MANIFEST).filter(d => !spriteImage(d.id)).map(d => d.arquivo); }
