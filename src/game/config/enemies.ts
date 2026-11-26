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

export const SPAWN = {
  inimigo: "zumbi_comum",
  maxAtivos: 15, // só os mais próximos ficam ativos
  distanciaSumir: 1500,
  dia: { intervalo: 22, maxVivos: 4 },
  noite: { base: 14, porNoite: 5, intervalo: 3.5, grupoMin: 1, grupoMax: 3 },
};

/** horda de teste (etapa 2), usada até o novo sistema de dia/noite entrar */
export const HORDE = { inimigo: "zumbi_comum", total: 30, maxAtivos: 15, intervaloGrupo: 6, primeiroGrupo: 2, tamanhoInicial: 3, tamanhoMax: 6 };
