import type { Rarity } from "./weapons";
export type ToolKind = "machado" | "picareta";

export interface ResourceDef {
  id: string;
  nome: string;
  forma: "arvore" | "pedra" | "graveto";
  raio: [number, number];
  colide: boolean;
  ferramenta: ToolKind | null;
  /** nível mínimo da ferramenta (1 madeira, 2 pedra, 3 ferro) */
  nivelMin: number;
  /** pode coletar com a mão (mais devagar) */
  maoPermitida: boolean;
  tempo: number; // s por coleta com velocidade 1
  usos: [number, number];
  drops: { item: string; qtd: number }[];
  cor: string;
  corVeio?: string;
  mapaCor: string;
  raridade?: Rarity;
  nivel?: number;
  sprites?: string[];
  reapareceDias?: number;
}

export const RESOURCES: Record<string, ResourceDef> = {
   arvore: { id: "arvore", nome: "árvore", forma: "arvore", raio: [18, 34], colide: true, ferramenta: "machado", nivelMin: 1, maoPermitida: true, tempo: 1, usos: [5, 8], drops: [{ item: "madeira", qtd: 1 }], sprites: ["oak", "pine", "dead_tree", "broken_tree"], reapareceDias: 3, cor: "#2b1e14", mapaCor: "#16200f" },
   graveto: { id: "graveto", nome: "gravetos", forma: "graveto", raio: [8, 10], colide: false, ferramenta: null, nivelMin: 0, maoPermitida: true, tempo: 0.2, usos: [2, 3], drops: [{ item: "graveto", qtd: 1 }], sprites: ["twigs"], reapareceDias: 2, cor: "#6b4c2e", mapaCor: "#3a2f1e" },
   arbusto: { id: "arbusto", nome: "arbusto", forma: "graveto", raio: [12, 18], colide: false, ferramenta: "machado", nivelMin: 1, maoPermitida: true, tempo: 0.6, usos: [2, 3], drops: [{ item: "graveto", qtd: 1 }], sprites: ["shrub", "shrub_dry"], reapareceDias: 2, cor: "#3a4930", mapaCor: "#354630" },
  pedra: { id: "pedra", nome: "pedra", forma: "pedra", raio: [12, 24], colide: true, ferramenta: "picareta", nivelMin: 1, maoPermitida: false, tempo: 1.8, usos: [2, 3], drops: [{ item: "pedra", qtd: 2 }], cor: "#4a4c46", mapaCor: "#8a8a82" },
  carvao: { id: "carvao", nome: "carvão", forma: "pedra", raio: [13, 20], colide: true, ferramenta: "picareta", nivelMin: 1, maoPermitida: false, tempo: 2, usos: [2, 3], drops: [{ item: "carvao", qtd: 2 }], cor: "#3a3a38", corVeio: "#0d0d0d", mapaCor: "#111111" },
  ferro: { id: "ferro", nome: "minério de ferro", forma: "pedra", raio: [13, 20], colide: true, ferramenta: "picareta", nivelMin: 2, maoPermitida: false, tempo: 2.6, usos: [2, 2], drops: [{ item: "ferro", qtd: 1 }], cor: "#4a4440", corVeio: "#b0704a", mapaCor: "#c07850" },
  quartzo: { id: "quartzo", nome: "quartzo branco", forma: "pedra", raio: [12, 18], colide: true, ferramenta: "picareta", nivelMin: 2, maoPermitida: false, tempo: 3, usos: [1, 2], drops: [{ item: "quartzo", qtd: 1 }], cor: "#4a4a4c", corVeio: "#e8ecf2", mapaCor: "#f0f0ff", raridade: "incomum" },
};

/** pesos de aparecimento por bioma */
export const BIOME_SPAWNS: Record<"floresta" | "pedreira", Record<string, number>> = {
  floresta: { arvore: 60, graveto: 22, arbusto: 10, pedra: 8, carvao: 3, ferro: 2 },
  pedreira: { pedra: 38, carvao: 18, ferro: 16, quartzo: 9, arvore: 6, graveto: 6, arbusto: 4 },
};

for (const [id, sprites] of Object.entries({ pedra: ["rock", "rock_alt"], carvao: ["coal"], ferro: ["iron"], quartzo: ["quartz"] })) {
  const def = RESOURCES[id];
  if (def) { def.sprites = sprites; def.reapareceDias = 3; def.drops = [{ item: id, qtd: 1 }]; }
}

export const HARVEST = { maoVelocidade: 1 / 3, alcance: 42 };
