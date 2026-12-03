export type WeaponType = "mao" | "fogo";
export type Rarity = "comum" | "incomum" | "rara" | "epica" | "lendaria";

export type GripPose = "pistola" | "lamina" | "pesada" | "ferramenta" | "maos";
type Vec = [number, number, number];
/** Empunhadura em coordenadas locais do modelo da arma (+x ao longo da arma, y para cima). */
export interface GripDef {
  principal: Vec;
  apoio: Vec;
  pose: GripPose;
  /** pose base da arma no referencial da mira (origem no quadril) */
  posicao: Vec;
  rotacao: Vec;
}

export interface WeaponDef {
  empunhadura: GripDef;
  id: string;
  nome: string;
  tipo: WeaponType;
  dano: number;
  /** mão: alcance do golpe; fogo: distância máxima do projétil */
  alcance: number;
  /** mão: abertura do arco em graus (área) */
  arco?: number;
  /** segundos entre ataques */
  cadencia: number;
  /** atraso antes do golpe acertar (s) */
  preparo?: number;
  custoEstamina: number;
  empurrao: number;
  /** fogo */
  municaoInicial?: number; // reserva inicial
  carregador?: number; // balas por pente
  tempoRecarga?: number; // s
  velocidadeProjetil?: number;
  /** fogo: alcance extra por nível acima de 1 (armas de mão não ganham alcance) */
  alcancePorNivel?: number;
  /** arma grande: segura com as duas mãos */
  duasMaos?: boolean;
  /** ainda não usados */
  raridade?: Rarity;
  nivel?: number;
  /** só armas de mão terão durabilidade no futuro */
  durabilidade?: number;
  cor: string;
}

export const WEAPONS: WeaponDef[] = [
  { id: "espada_longa", nome: "Espada Longa", tipo: "mao", dano: 34, alcance: 62, arco: 110, cadencia: 0.45, preparo: 0.05, custoEstamina: 18, empurrao: 90, raridade: "comum", nivel: 1, cor: "#cfd3d6", empunhadura: { principal: [3, 0, 0], apoio: [-4, 0, 0], pose: "lamina", posicao: [12, 15, 3], rotacao: [0, 0, 0.75] } },
  { id: "machado_lenhador", nome: "Machado de Lenhador", tipo: "mao", dano: 48, alcance: 70, arco: 220, cadencia: 0.9, preparo: 0.22, duasMaos: true, custoEstamina: 32, empurrao: 160, raridade: "comum", nivel: 1, cor: "#a07a4a", empunhadura: { principal: [2, 0, 0], apoio: [17, 0, 0], pose: "pesada", posicao: [5, 12, 3], rotacao: [0, 0, 0.55] } },
  { id: "pistola_9mm", nome: "Pistola 9mm", tipo: "fogo", dano: 26, alcance: 520, cadencia: 0.28, custoEstamina: 3, empurrao: 50, municaoInicial: 36, carregador: 12, tempoRecarga: 1.3, velocidadeProjetil: 950, alcancePorNivel: 80, raridade: "comum", nivel: 1, cor: "#ffd27a", empunhadura: { principal: [5, -6, 0.5], apoio: [4, -9, -2.5], pose: "pistola", posicao: [15, 22, 2], rotacao: [0, 0, 0] } },
];

export const WEAPON_BY_ID: Record<string, WeaponDef> = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

/** Alcance real: armas de fogo ganham alcance com o nível; armas de mão não. */
export function alcanceEfetivo(w: WeaponDef, nivel = 1) {
  if (w.tipo === "fogo") return w.alcance + Math.max(0, nivel - 1) * (w.alcancePorNivel ?? 0);
  return w.alcance;
}

/** Empunhaduras das ferramentas de coleta (não são armas de combate) e das mãos vazias. */
export const TOOL_GRIPS: Record<"machado" | "picareta" | "maos", GripDef> = {
  machado: { principal: [2, 0, 0], apoio: [15, 0, 0], pose: "ferramenta", posicao: [5, 12, 3], rotacao: [0, 0, 0.5] },
  picareta: { principal: [2, 0, 0], apoio: [15, 0, 0], pose: "ferramenta", posicao: [5, 12, 3], rotacao: [0, 0, 0.5] },
  maos: { principal: [0, 0, 3], apoio: [0, 0, -3], pose: "maos", posicao: [12, 16, 0], rotacao: [0, 0, 0] },
};

export function gripFor(id: string): GripDef {
  const weapon = WEAPON_BY_ID[id];
  if (weapon) return weapon.empunhadura;
  if (id.includes("machado")) return TOOL_GRIPS.machado;
  if (id.includes("picareta")) return TOOL_GRIPS.picareta;
  return TOOL_GRIPS.maos;
}
