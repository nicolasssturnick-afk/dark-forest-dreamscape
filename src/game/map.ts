export interface Obstacle { kind: "tree" | "rock"; x: number; y: number; r: number; seed: number }
export interface Torch { x: number; y: number; radius: number }
export interface GameMap { width: number; height: number; obstacles: Obstacle[]; torches: Torch[]; grass: { x: number; y: number; s: number }[] }

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function createTestMap(): GameMap {
  const r = rng(1337);
  const width = 2400, height = 2400;
  const obstacles: Obstacle[] = [];
  const cx = width / 2, cy = height / 2;
  for (let i = 0; i < 220; i++) {
    const x = 60 + r() * (width - 120), y = 60 + r() * (height - 120);
    if (Math.hypot(x - cx, y - cy) < 160) continue;
    const tree = r() < 0.72;
    const rad = tree ? 18 + r() * 16 : 12 + r() * 14;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + rad + 20)) continue;
    obstacles.push({ kind: tree ? "tree" : "rock", x, y, r: rad, seed: r() });
  }
  const grass = Array.from({ length: 900 }, () => ({ x: r() * width, y: r() * height, s: 2 + r() * 5 }));
  return { width, height, obstacles, torches: [{ x: cx + 180, y: cy - 60, radius: 230 }], grass };
}

export function resolveCollisions(map: GameMap, p: { x: number; y: number }, radius: number) {
  for (const o of map.obstacles) {
    const cr = o.kind === "tree" ? o.r * 0.45 : o.r; // colide com o tronco
    const dx = p.x - o.x, dy = p.y - o.y;
    const d = Math.hypot(dx, dy), min = cr + radius;
    if (d < min && d > 0.0001) { p.x = o.x + (dx / d) * min; p.y = o.y + (dy / d) * min; }
  }
  p.x = Math.max(radius, Math.min(map.width - radius, p.x));
  p.y = Math.max(radius, Math.min(map.height - radius, p.y));
}
