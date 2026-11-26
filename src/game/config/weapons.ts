export type WeaponType = "mao" | "fogo";
export type Rarity = "comum" | "incomum" | "rara" | "epica" | "lendaria";

export interface WeaponDef {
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
  { id: "espada_longa", nome: "Espada Longa", tipo: "mao", dano: 34, alcance: 62, arco: 110, cadencia: 0.45, preparo: 0.05, custoEstamina: 18, empurrao: 90, raridade: "comum", nivel: 1, cor: "#cfd3d6" },
  { id: "machado_lenhador", nome: "Machado de Lenhador", tipo: "mao", dano: 48, alcance: 70, arco: 220, cadencia: 0.9, preparo: 0.22, duasMaos: true, custoEstamina: 32, empurrao: 160, raridade: "comum", nivel: 1, cor: "#a07a4a" },
  { id: "pistola_9mm", nome: "Pistola 9mm", tipo: "fogo", dano: 26, alcance: 520, cadencia: 0.28, custoEstamina: 3, empurrao: 50, municaoInicial: 36, carregador: 12, tempoRecarga: 1.3, velocidadeProjetil: 950, alcancePorNivel: 80, raridade: "comum", nivel: 1, cor: "#ffd27a" },
];

export const WEAPON_BY_ID: Record<string, WeaponDef> = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

/** Alcance real: armas de fogo ganham alcance com o nível; armas de mão não. */
export function alcanceEfetivo(w: WeaponDef, nivel = 1) {
  if (w.tipo === "fogo") return w.alcance + Math.max(0, nivel - 1) * (w.alcancePorNivel ?? 0);
  return w.alcance;
}
