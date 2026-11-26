export interface LootOption { item?: string; arma?: string; peso: number; min?: number; max?: number; chanceRara?: number }
export interface LootTable { nome: string; rolagens: [number, number]; opcoes: LootOption[] }

export const LOOT: Record<"comum" | "medio", LootTable> = {
  comum: {
    nome: "Baú velho",
    rolagens: [2, 3],
    opcoes: [
      { item: "bandagem", peso: 3 },
      { item: "comida", peso: 3 },
      { item: "agua", peso: 3 },
      { item: "municao_9mm", peso: 3, min: 6, max: 12 },
      { item: "graveto", peso: 2, min: 2, max: 4 },
      { item: "madeira", peso: 2, min: 1, max: 3 },
      { arma: "espada_longa", peso: 0.6, chanceRara: 0.08 },
      { arma: "machado_lenhador", peso: 0.6, chanceRara: 0.08 },
      { arma: "pistola_9mm", peso: 0.4, chanceRara: 0.08 },
    ],
  },
  medio: {
    nome: "Baú reforçado",
    rolagens: [3, 4],
    opcoes: [
      { item: "bandagem", peso: 4, min: 1, max: 2 },
      { item: "comida", peso: 2 },
      { item: "agua", peso: 2 },
      { item: "municao_9mm", peso: 4, min: 10, max: 20 },
      { item: "ferro", peso: 1, min: 1, max: 2 },
      { arma: "machado_lenhador", peso: 1.2, chanceRara: 0.2 },
      { arma: "pistola_9mm", peso: 1.2, chanceRara: 0.2 },
      { arma: "espada_longa", peso: 1, chanceRara: 0.2 },
    ],
  },
};
