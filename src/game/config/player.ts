export const PLAYER = {
  radius: 14,
  speed: 170, // px/s
  maxHealth: 100,
  maxStamina: 100,
};
export const LIGHT = {
  flashlightRange: 340,
  flashlightAngle: Math.PI / 3.2,
  ambientVisibility: 0.4, // fora do cone
  playerAura: 70,
};
export const STAMINA = {
  regen: 22, // por segundo
  atrasoRegen: 0.6, // s após atacar/esquivar
  minParaVoltar: 30, // após esgotar
};
export const DODGE = { custo: 22, duracao: 0.26, velocidade: 520, invulneravel: 0.32, recarga: 0.15 };

export const WATER = { speed: 0.5, surface: -5, playerNeck: 56, enemyNeck: 54, transition: 5 };
