import { LOOT } from "./config/loot";
import { mulberry, hashStr } from "./noise";

export interface LootEntry { item?: string; arma?: string; nivel?: number; qtd: number }

export function rollLoot(tipo: "comum" | "medio", id: string, seed: number): LootEntry[] {
  const t = LOOT[tipo], rng = mulberry(hashStr(id) ^ seed);
  const n = t.rolagens[0] + Math.floor(rng() * (t.rolagens[1] - t.rolagens[0] + 1));
  const total = t.opcoes.reduce((s, o) => s + o.peso, 0);
  const out: LootEntry[] = [];
  for (let i = 0; i < n; i++) {
    let r = rng() * total;
    const o = t.opcoes.find((op) => (r -= op.peso) <= 0) ?? t.opcoes[0];
    if (!o) continue;
    if (o.arma) { out.push({ arma: o.arma, nivel: rng() < (o.chanceRara ?? 0) ? 2 : 1, qtd: 1 }); continue; }
    const min = o.min ?? 1, max = o.max ?? min;
    const qtd = min + Math.floor(rng() * (max - min + 1));
    const ex = out.find((e) => e.item === o.item);
    if (ex) ex.qtd += qtd; else if (o.item) out.push({ item: o.item, qtd });
  }
  return out;
}
