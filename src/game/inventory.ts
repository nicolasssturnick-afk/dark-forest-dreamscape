import { ITEM_BY_ID, MOCHILA, type Recipe } from "./config/items";
import type { ToolKind } from "./config/resources";

export interface Slot { item: string; qtd: number; dur?: number; raridade?: "comum" | "rara" }

export class Inventory {
  slots: (Slot | null)[];
  constructor(slots?: (Slot | null)[]) {
    this.slots = Array.from({ length: MOCHILA.slots }, (_, i) => slots?.[i] ?? null);
  }
  /** retorna o que não coube */
  add(id: string, qtd: number): number {
    const def = ITEM_BY_ID[id]; if (!def) return qtd;
    let left = qtd;
    if (def.pilha > 1) for (const s of this.slots) {
      if (!s || s.item !== id || left <= 0) continue;
      const take = Math.min(def.pilha - s.qtd, left); s.qtd += take; left -= take;
    }
    for (let i = 0; i < this.slots.length && left > 0; i++) {
      if (this.slots[i]) continue;
      const take = Math.min(def.pilha, left);
      this.slots[i] = def.durabilidade ? { item: id, qtd: take, dur: def.durabilidade } : { item: id, qtd: take };
      left -= take;
    }
    return left;
  }
  count(id: string) { return this.slots.reduce((n, s) => n + (s && s.item === id ? s.qtd : 0), 0); }
  remove(id: string, qtd: number) {
    if (this.count(id) < qtd) return false;
    for (let i = this.slots.length - 1; i >= 0 && qtd > 0; i--) {
      const s = this.slots[i]; if (!s || s.item !== id) continue;
      const take = Math.min(s.qtd, qtd); s.qtd -= take; qtd -= take;
      if (s.qtd <= 0) this.slots[i] = null;
    }
    return true;
  }
  bestTool(kind: ToolKind) {
    let best: { slot: number; nivel: number; vel: number } | null = null;
    this.slots.forEach((s, i) => {
      const d = s && ITEM_BY_ID[s.item];
      if (!s || !d || d.ferramenta !== kind || (s.dur ?? 1) <= 0) return;
      const nivel = d.nivelFerramenta ?? 1;
      if (!best || nivel > best.nivel) best = { slot: i, nivel, vel: d.velocidade ?? 1 };
    });
    return best as { slot: number; nivel: number; vel: number } | null;
  }
  /** gasta durabilidade; true se quebrou */
  wear(slot: number) {
    const s = this.slots[slot]; if (!s || s.dur == null) return false;
    s.dur -= 1;
    if (s.dur <= 0) { this.slots[slot] = null; return true; }
    return false;
  }
  canCraft(r: Recipe) {
    if (!r.custo.every((c) => this.count(c.item) >= c.qtd)) return false;
    const sim = new Inventory(this.slots.map((s) => (s ? { ...s } : null)));
    for (const c of r.custo) sim.remove(c.item, c.qtd);
    return sim.add(r.resultado, 1) === 0;
  }
  craft(r: Recipe) {
    if (!this.canCraft(r)) return false;
    for (const c of r.custo) this.remove(c.item, c.qtd);
    this.add(r.resultado, 1);
    return true;
  }
}
