import { DAY } from "./config/world";

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function dayInfo(total: number) {
  const d = total / DAY.duracao + DAY.inicio;
  const f = d % 1;
  const day = Math.floor(d) + 1;
  // 0 = dia claro, 1 = noite fechada
  const night = smooth(0.58, 0.68, f) * (1 - smooth(0.92, 0.99, f));
  const phase = f < 0.35 ? "Manhã" : f < 0.62 ? "Tarde" : f < 0.95 ? "Noite" : "Madrugada";
  return { day, f, night, phase, isNight: night > 0.5 };
}
