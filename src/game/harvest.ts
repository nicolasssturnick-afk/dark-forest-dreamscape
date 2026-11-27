import { HARVEST, RESOURCES } from './config/resources';
import { ITEM_BY_ID } from './config/items';
import type { Inventory } from './inventory';
import type { Obstacle } from './map';
export function harvestAccess(node: Obstacle, inventory: Inventory) {
  const def=RESOURCES[node.resource];if(!def||node.hits<=0)return {allowed:false,seconds:0,slot:null,message:'Recurso esgotado'};
  const tool=def.ferramenta?inventory.bestTool(def.ferramenta):null;
  if(tool&&tool.nivel>=def.nivelMin) return {allowed:true,seconds:def.tempo/tool.vel,slot:tool.slot,message:ITEM_BY_ID[inventory.slots[tool.slot]?.item??'']?.nome??''};
  if(def.maoPermitida) return {allowed:true,seconds:def.tempo/HARVEST.maoVelocidade,slot:null,message:'Coletar com a mão'};
  return {allowed:false,seconds:0,slot:null,message:`Precisa de picareta de ${def.nivelMin===1?'madeira':'pedra'} ou melhor`};
}
export function harvestHit(node: Obstacle, inventory: Inventory,day: number) {
  const access=harvestAccess(node,inventory),def=RESOURCES[node.resource];
  if(!access.allowed||!def)return null;
  const drop=def.drops[0];if(!drop)return null;
  if(inventory.add(drop.item,1)>0)return {item:drop.item,full:true,broken:false};
  node.hits--; if(node.hits===0)node.exhaustedDay=day;
  const broken=access.slot!==null?inventory.wear(access.slot):false;
  return {item:drop.item,full:false,broken};
}
