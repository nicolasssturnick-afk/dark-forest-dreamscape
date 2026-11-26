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
  /** ainda não usados */
  raridade?: Rarity;
  nivel?: number;
  /** só armas de mão terão durabilidade no futuro */
  durabilidade?: number;
  cor: string;
}

export const WEAPONS: WeaponDef[] = [
  { id: "espada_longa", nome: "Espada Longa", tipo: "mao", dano: 34, alcance: 62, arco: 110, cadencia: 0.45, preparo: 0.05, custoEstamina: 18, empurrao: 90, raridade: "comum", nivel: 1, cor: "#cfd3d6" },
  { id: "machado_lenhador", nome: "Machado de Lenhador", tipo: "mao", dano: 48, alcance: 70, arco: 220, cadencia: 0.9, preparo: 0.22, custoEstamina: 32, empurrao: 160, raridade: "comum", nivel: 1, cor: "#a07a4a" },
  { id: "pistola_9mm", nome: "Pistola 9mm", tipo: "fogo", dano: 26, alcance: 520, cadencia: 0.28, custoEstamina: 3, empurrao: 50, municaoInicial: 36, carregador: 12, tempoRecarga: 1.3, velocidadeProjetil: 950, raridade: "comum", nivel: 1, cor: "#ffd27a" },
];
