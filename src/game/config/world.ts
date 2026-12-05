export const WORLD = {
  seed: 20261126,
  chunkSize: 512,
  loadedSide: 30, // janela de regiões carregadas
  spawn: 10240, // preserva a clareira e os saves existentes
  cell: 32, // célula de terreno (água/colisão)
  mapCell: 64, // célula do mapa revelado
  spawnClear: 220,
  tentativasPorChunk: 30,
  bauComum: 0.16,
  bauMedio: 0.05,
  biomas: { lagoEscala: 1500, lagoLimite: 0.69, rioEscala: 2800, rioLargura: 0.014, pedreiraEscala: 1700, pedreiraLimite: 0.63 },
  cores: {
    floresta: ["#1c2216", "#1f2618", "#1a1f14"],
    pedreira: ["#38352f", "#3d3a33", "#33302a"],
    agua: ["#0a151b", "#0c1820", "#09131a"],
  },
  mapaCores: { floresta: "#24301c", pedreira: "#57534a", agua: "#1e3a4a" },
};

export const DAY = { duracao: 900, inicio: 0.08 }; // 15 min por dia
