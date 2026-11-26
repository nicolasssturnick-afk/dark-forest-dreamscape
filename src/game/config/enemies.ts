export interface EnemyDef {
  id: string;
  nome: string;
  vida: number;
  velocidade: number;
  dano: number;
  raio: number;
  alcanceAtaque: number;
  intervaloAtaque: number;
  almas: number;
  corPele: string;
  corRoupa: string;
}

export const ENEMIES: Record<string, EnemyDef> = {
  zumbi_comum: { id: "zumbi_comum", nome: "Zumbi Comum", vida: 60, velocidade: 62, dano: 8, raio: 14, alcanceAtaque: 26, intervaloAtaque: 1.1, almas: 5, corPele: "#6f7a5c", corRoupa: "#3a3128" },
};

export const HORDE = {
  inimigo: "zumbi_comum",
  total: 30,
  maxAtivos: 15,
  intervaloGrupo: 6, // s
  primeiroGrupo: 2,
  tamanhoInicial: 3,
  tamanhoMax: 6,
};
