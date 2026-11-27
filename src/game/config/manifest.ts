// Painted sprite dimensions are logical world pixels; anchors are normalized.
import a0 from "../../assets/oak.png.asset.json";
import a1 from "../../assets/pine.png.asset.json";
import a2 from "../../assets/dead_tree.png.asset.json";
import a3 from "../../assets/broken_tree.png.asset.json";
import a4 from "../../assets/shrub.png.asset.json";
import a5 from "../../assets/shrub_dry.png.asset.json";
import a6 from "../../assets/rock.png.asset.json";
import a7 from "../../assets/rock_alt.png.asset.json";
import a8 from "../../assets/iron.png.asset.json";
import a9 from "../../assets/coal.png.asset.json";
import a10 from "../../assets/quartz.png.asset.json";
import a11 from "../../assets/stump.png.asset.json";
import a12 from "../../assets/rubble.png.asset.json";
import a13 from "../../assets/grass.png.asset.json";
import a14 from "../../assets/leaves.png.asset.json";
import a15 from "../../assets/bones.png.asset.json";
import a16 from "../../assets/twigs.png.asset.json";
import a17 from "../../assets/chest.png.asset.json";
import a18 from "../../assets/chest_open.png.asset.json";
import a19 from "../../assets/torch.png.asset.json";
import a20 from "../../assets/forest.png.asset.json";
import a21 from "../../assets/forest_alt.png.asset.json";
import a22 from "../../assets/quarry.png.asset.json";
import a23 from "../../assets/water.png.asset.json";
import a24 from "../../assets/icon_madeira.png.asset.json";
import a25 from "../../assets/icon_graveto.png.asset.json";
import a26 from "../../assets/icon_pedra.png.asset.json";
import a27 from "../../assets/icon_carvao.png.asset.json";
import a28 from "../../assets/icon_ferro.png.asset.json";
import a29 from "../../assets/icon_quartzo.png.asset.json";
import a30 from "../../assets/icon_machado_madeira.png.asset.json";
import a31 from "../../assets/icon_machado_pedra.png.asset.json";
import a32 from "../../assets/icon_machado_ferro.png.asset.json";
import a33 from "../../assets/icon_picareta_madeira.png.asset.json";
import a34 from "../../assets/icon_picareta_pedra.png.asset.json";
import a35 from "../../assets/icon_picareta_ferro.png.asset.json";
import a36 from "../../assets/icon_bandagem.png.asset.json";
import a37 from "../../assets/icon_comida.png.asset.json";
import a38 from "../../assets/icon_agua.png.asset.json";
import a39 from "../../assets/icon_municao_9mm.png.asset.json";
import a40 from "../../assets/icon_espada_longa.png.asset.json";
import a41 from "../../assets/icon_machado_lenhador.png.asset.json";
import a42 from "../../assets/icon_pistola_9mm.png.asset.json";
import a43 from "../../assets/icon_backpack.png.asset.json";
export interface SpriteDef { id: string; arquivo: string; url: string; ancora: [number, number]; tamanho: [number, number] }
export const MANIFEST: Record<string, SpriteDef> = {
  "oak": { id: "oak", arquivo: "oak.png", url: a0.url, ancora: [0.5, 0.92], tamanho: [160, 220] },
  "pine": { id: "pine", arquivo: "pine.png", url: a1.url, ancora: [0.5, 0.92], tamanho: [160, 220] },
  "dead_tree": { id: "dead_tree", arquivo: "dead_tree.png", url: a2.url, ancora: [0.5, 0.92], tamanho: [160, 220] },
  "broken_tree": { id: "broken_tree", arquivo: "broken_tree.png", url: a3.url, ancora: [0.5, 0.92], tamanho: [160, 220] },
  "shrub": { id: "shrub", arquivo: "shrub.png", url: a4.url, ancora: [0.5, 0.92], tamanho: [60, 45] },
  "shrub_dry": { id: "shrub_dry", arquivo: "shrub_dry.png", url: a5.url, ancora: [0.5, 0.92], tamanho: [60, 45] },
  "rock": { id: "rock", arquivo: "rock.png", url: a6.url, ancora: [0.5, 0.92], tamanho: [90, 75] },
  "rock_alt": { id: "rock_alt", arquivo: "rock_alt.png", url: a7.url, ancora: [0.5, 0.92], tamanho: [90, 75] },
  "iron": { id: "iron", arquivo: "iron.png", url: a8.url, ancora: [0.5, 0.92], tamanho: [90, 75] },
  "coal": { id: "coal", arquivo: "coal.png", url: a9.url, ancora: [0.5, 0.92], tamanho: [90, 75] },
  "quartz": { id: "quartz", arquivo: "quartz.png", url: a10.url, ancora: [0.5, 0.92], tamanho: [90, 75] },
  "stump": { id: "stump", arquivo: "stump.png", url: a11.url, ancora: [0.5, 0.92], tamanho: [60, 45] },
  "rubble": { id: "rubble", arquivo: "rubble.png", url: a12.url, ancora: [0.5, 0.92], tamanho: [60, 45] },
  "grass": { id: "grass", arquivo: "grass.png", url: a13.url, ancora: [0.5, 0.92], tamanho: [60, 45] },
  "leaves": { id: "leaves", arquivo: "leaves.png", url: a14.url, ancora: [0.5, 0.92], tamanho: [60, 45] },
  "bones": { id: "bones", arquivo: "bones.png", url: a15.url, ancora: [0.5, 0.92], tamanho: [60, 45] },
  "twigs": { id: "twigs", arquivo: "twigs.png", url: a16.url, ancora: [0.5, 0.92], tamanho: [60, 45] },
  "chest": { id: "chest", arquivo: "chest.png", url: a17.url, ancora: [0.5, 0.92], tamanho: [78, 62] },
  "chest_open": { id: "chest_open", arquivo: "chest_open.png", url: a18.url, ancora: [0.5, 0.92], tamanho: [78, 62] },
  "torch": { id: "torch", arquivo: "torch.png", url: a19.url, ancora: [0.5, 0.92], tamanho: [60, 100] },
  "forest": { id: "forest", arquivo: "forest.png", url: a20.url, ancora: [0.5, 0.92], tamanho: [256, 256] },
  "forest_alt": { id: "forest_alt", arquivo: "forest_alt.png", url: a21.url, ancora: [0.5, 0.92], tamanho: [256, 256] },
  "quarry": { id: "quarry", arquivo: "quarry.png", url: a22.url, ancora: [0.5, 0.92], tamanho: [256, 256] },
  "water": { id: "water", arquivo: "water.png", url: a23.url, ancora: [0.5, 0.92], tamanho: [256, 256] },
  "icon_madeira": { id: "icon_madeira", arquivo: "icon_madeira.png", url: a24.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_graveto": { id: "icon_graveto", arquivo: "icon_graveto.png", url: a25.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_pedra": { id: "icon_pedra", arquivo: "icon_pedra.png", url: a26.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_carvao": { id: "icon_carvao", arquivo: "icon_carvao.png", url: a27.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_ferro": { id: "icon_ferro", arquivo: "icon_ferro.png", url: a28.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_quartzo": { id: "icon_quartzo", arquivo: "icon_quartzo.png", url: a29.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_machado_madeira": { id: "icon_machado_madeira", arquivo: "icon_machado_madeira.png", url: a30.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_machado_pedra": { id: "icon_machado_pedra", arquivo: "icon_machado_pedra.png", url: a31.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_machado_ferro": { id: "icon_machado_ferro", arquivo: "icon_machado_ferro.png", url: a32.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_picareta_madeira": { id: "icon_picareta_madeira", arquivo: "icon_picareta_madeira.png", url: a33.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_picareta_pedra": { id: "icon_picareta_pedra", arquivo: "icon_picareta_pedra.png", url: a34.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_picareta_ferro": { id: "icon_picareta_ferro", arquivo: "icon_picareta_ferro.png", url: a35.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_bandagem": { id: "icon_bandagem", arquivo: "icon_bandagem.png", url: a36.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_comida": { id: "icon_comida", arquivo: "icon_comida.png", url: a37.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_agua": { id: "icon_agua", arquivo: "icon_agua.png", url: a38.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_municao_9mm": { id: "icon_municao_9mm", arquivo: "icon_municao_9mm.png", url: a39.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_espada_longa": { id: "icon_espada_longa", arquivo: "icon_espada_longa.png", url: a40.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_machado_lenhador": { id: "icon_machado_lenhador", arquivo: "icon_machado_lenhador.png", url: a41.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_pistola_9mm": { id: "icon_pistola_9mm", arquivo: "icon_pistola_9mm.png", url: a42.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
  "icon_backpack": { id: "icon_backpack", arquivo: "icon_backpack.png", url: a43.url, ancora: [0.5, 0.92], tamanho: [56, 56] },
};
