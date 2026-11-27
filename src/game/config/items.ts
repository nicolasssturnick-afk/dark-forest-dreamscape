import { WEAPONS, type Rarity } from "./weapons";
import type { ToolKind } from "./resources";

export type ItemTipo = "recurso" | "ferramenta" | "consumivel" | "municao" | "arma";

export interface ItemDef {
  id: string;
  nome: string;
  tipo: ItemTipo;
  pilha: number; // limite por slot
  icone: string;
  cor: string;
  raridade?: Rarity;
  nivel?: number;
  // ferramentas
  ferramenta?: ToolKind;
  nivelFerramenta?: number;
  velocidade?: number;
  durabilidade?: number;
  // consumíveis
  cura?: number;
  // munição
  municaoPara?: string;
}

const tool = (id: string, nome: string, ferramenta: ToolKind, nivelFerramenta: number, velocidade: number, durabilidade: number, cor: string): ItemDef =>
  ({ id, nome, tipo: "ferramenta", pilha: 1, icone: ferramenta === "machado" ? "🪓" : "⛏", cor, ferramenta, nivelFerramenta, velocidade, durabilidade, raridade: "comum", nivel: 1 });

export const ITEMS: ItemDef[] = [
  { id: "madeira", nome: "Madeira", tipo: "recurso", pilha: 20, icone: "▬", cor: "#8a6038" },
  { id: "graveto", nome: "Gravetos", tipo: "recurso", pilha: 20, icone: "⟋", cor: "#a07a4a" },
  { id: "pedra", nome: "Pedra", tipo: "recurso", pilha: 20, icone: "●", cor: "#8a8a82" },
  { id: "carvao", nome: "Carvão", tipo: "recurso", pilha: 20, icone: "◆", cor: "#3a3a3a" },
  { id: "ferro", nome: "Ferro", tipo: "recurso", pilha: 15, icone: "◆", cor: "#c07850" },
  { id: "quartzo", nome: "Quartzo branco", tipo: "recurso", pilha: 10, icone: "◇", cor: "#f0f0ff", raridade: "incomum" },
  tool("machado_madeira", "Machado de madeira", "machado", 1, 1, 30, "#8a6038"),
  tool("machado_pedra", "Machado de pedra", "machado", 2, 1.5, 60, "#8a8a82"),
  tool("machado_ferro", "Machado de ferro", "machado", 3, 2.2, 120, "#c07850"),
  tool("picareta_madeira", "Picareta de madeira", "picareta", 1, 1, 30, "#8a6038"),
  tool("picareta_pedra", "Picareta de pedra", "picareta", 2, 1.5, 60, "#8a8a82"),
  tool("picareta_ferro", "Picareta de ferro", "picareta", 3, 2.2, 120, "#c07850"),
  { id: "bandagem", nome: "Bandagem", tipo: "consumivel", pilha: 5, icone: "✚", cor: "#e8e0d0", cura: 50 },
  { id: "comida", nome: "Comida enlatada", tipo: "consumivel", pilha: 5, icone: "▣", cor: "#b08a4a" },
  { id: "agua", nome: "Água", tipo: "consumivel", pilha: 5, icone: "◉", cor: "#6aa0c0" },
  { id: "municao_9mm", nome: "Munição 9mm", tipo: "municao", pilha: 60, icone: "⁞", cor: "#ffd27a", municaoPara: "pistola_9mm" },
];

for (const w of WEAPONS) ITEMS.push({ id: w.id, nome: w.nome, tipo: "arma", pilha: 1, icone: "", cor: w.cor, raridade: w.raridade ?? "comum", nivel: 1 });

export const ITEM_BY_ID: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export const MOCHILA = { slots: 5 };

export interface Recipe { resultado: string; custo: { item: string; qtd: number }[] }
const r = (resultado: string, material: string): Recipe => ({ resultado, custo: [{ item: material, qtd: 3 }, { item: "graveto", qtd: 2 }] });
export const RECIPES: Recipe[] = [
  r("machado_madeira", "madeira"), r("picareta_madeira", "madeira"),
  r("machado_pedra", "pedra"), r("picareta_pedra", "pedra"),
  r("machado_ferro", "ferro"), r("picareta_ferro", "ferro"),
];
