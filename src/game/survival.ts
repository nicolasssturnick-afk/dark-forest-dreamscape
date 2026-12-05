import { Inventory } from './inventory';
import { RESOURCES, HARVEST } from './config/resources';
import { EFFECTS } from './config/animations';
import { ITEM_BY_ID } from './config/items';
import { LOOT } from './config/loot';
import { WORLD } from './config/world';
import { dayInfo } from './daynight';
import { rollLoot, type LootEntry } from './loot';
import { harvestAccess, harvestHit } from './harvest';
import { drawSprite } from './sprites';
import { inWater, type GameMap, type Obstacle, type Chest } from './map';
import type { PlayerState, Combat } from './combat';
import type { Camera } from './camera';
import type { SavedGame } from './save';
export interface FloatingItem {item:string;x:number;y:number;t:number}
export interface Particle {x:number;y:number;vx:number;vy:number;t:number;kind:string}
export class Survival {
 inventory=new Inventory(); seconds=0; chests:Record<string,LootEntry[]>={};
 target:Obstacle|Chest|null=null;held=false;progress=0;message='';messageT=0;activeChest:Chest|null=null;
 particles:Particle[]=[];floaters:FloatingItem[]=[];swing=0;tool:string|null=null;heal=0;
 get day(){return dayInfo(this.seconds);}
 say(message:string){this.message=message;this.messageT=3;}
 selectTarget(map:GameMap,p:PlayerState) {
  if(inWater(map,p)){this.target=null;this.progress=0;this.held=false;this.swing=0;this.activeChest=null;return;}
  if(this.held&&this.target&&'hits' in this.target&&this.target.hits>0&&Math.hypot(this.target.x-p.x,this.target.y-p.y)<this.target.r+HARVEST.alcance+15)return;
  const options=[...map.obstacles.filter(o=>o.hits>0),...map.chests].filter(o=>!inWater(map,o));
  const next=options.filter(o=>Math.hypot(o.x-p.x,o.y-p.y)<('r' in o?o.r:20)+HARVEST.alcance).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0]??null;
  if(next?.id!==this.target?.id)this.progress=0;
  this.target=next;
 }
 update(dt:number,map:GameMap,p:PlayerState,combat:Combat) {
  this.seconds+=dt;this.messageT=Math.max(0,this.messageT-dt);this.swing=Math.max(0,this.swing-dt);this.heal=Math.max(0,this.heal-dt);
  for(const f of this.floaters)f.t+=dt;this.floaters=this.floaters.filter(f=>f.t<1.7);
  for(const particle of this.particles){particle.t+=dt;particle.x+=particle.vx*dt;particle.y+=particle.vy*dt;particle.vy+=100*dt;}
  this.particles=this.particles.filter(part=>part.t<.6);
  for(const o of map.obstacles){o.flash=Math.max(0,o.flash-dt);if(o.hits===0)o.fall=Math.min(EFFECTS.tombar,o.fall+dt);}
  for(const c of map.chests)if(this.chests[c.id])c.open=Math.min(1,c.open+dt/EFFECTS.abrirBau);
  this.selectTarget(map,p);
  const target=this.target;
  if(!this.held||!target||!('hits' in target)){this.progress=0;return;}
  const access=harvestAccess(target,this.inventory);
  if(!access.allowed){this.say(access.message);this.held=false;return;}
  const slot=access.slot!==null?this.inventory.slots[access.slot]:null;
  this.tool=slot?.item??null;
  this.progress+=dt;
  // One windup per complete beat, even at the slower bare-hand cadence.
  if(this.progress>=Math.max(0,access.seconds-EFFECTS.golpe)&&this.swing===0)this.swing=EFFECTS.golpe;
  if(this.progress<access.seconds)return;
  this.progress=0;
  const result=harvestHit(target,this.inventory,this.day.day);if(!result)return;
  if(result.full){this.say('Mochila cheia');this.held=false;return;}
  map.changes[target.id]={hits:target.hits,exhaustedDay:target.exhaustedDay};
  target.flash=EFFECTS.flash;combat.shake=Math.max(combat.shake,EFFECTS.tremida);
  this.floaters.push({item:result.item,x:target.x,y:target.y-35,t:0});
  for(let i=0;i<EFFECTS.particulas;i++)this.particles.push({x:target.x,y:target.y-20,vx:(Math.random()-.5)*140,vy:-Math.random()*120,t:0,kind:target.kind==='tree'?'leaves':target.resource==='ferro'?'icon_ferro':'rubble'});
  if(result.broken)this.say('Ferramenta quebrou');
  if(target.hits===0){this.held=false;this.target=null;}
 }
 interact(){
  if(!this.target)return;
  if('hits' in this.target){this.held=true;return;}
  const chest=this.target;
  if(!this.chests[chest.id])this.chests[chest.id]=rollLoot(chest.tipo,chest.id,WORLD.seed);
  this.activeChest=chest;
 }
 chestName(){return this.activeChest?LOOT[this.activeChest.tipo].nome:'';}
 take(index:number,combat:Combat) {
  if(!this.activeChest)return;
  const entries=this.chests[this.activeChest.id],entry=entries?.[index];if(!entry)return;
  if(entry.arma){
   const left=this.inventory.add(entry.arma,1);if(left){this.say('Mochila cheia');return;}
   const slot=this.inventory.slots.find(s=>s?.item===entry.arma);if(slot)slot.raridade=(entry.nivel??1)>1?'rara':'comum';
   entry.qtd=0;
  }else if(entry.item){entry.qtd=this.inventory.add(entry.item,entry.qtd);if(entry.qtd>0)this.say('Mochila cheia');}
  if(entries)this.chests[this.activeChest.id]=entries.filter(e=>e.qtd>0);
 }
 use(slotIndex:number,p:PlayerState,combat:Combat) {
  const slot=this.inventory.slots[slotIndex],def=slot&&ITEM_BY_ID[slot.item];if(!slot||!def)return;
  if(def.cura){if(p.health>=100){this.say('Vida já está cheia');return;}p.health=Math.min(100,p.health+def.cura);this.inventory.remove(slot.item,1);this.heal=EFFECTS.cura;}
  else if(def.municaoPara){combat.reserve[def.municaoPara]=(combat.reserve[def.municaoPara]??0)+slot.qtd;this.inventory.slots[slotIndex]=null;}
  else if(def.tipo==='arma'){combat.equip(slot.item);this.say(`${def.nome} equipada`);}
 }
 restore(save:SavedGame){this.inventory=new Inventory(save.slots.map(slot=>slot?{item:slot.item,qtd:slot.qtd,...(slot.dur!==undefined?{dur:slot.dur}:{}),...(slot.raridade?{raridade:slot.raridade}:{})}:null));this.seconds=save.seconds;this.chests=Object.fromEntries(Object.entries(save.chests).map(([id,entries])=>[id,entries.map(e=>({qtd:e.qtd,...(e.item?{item:e.item}:{}),...(e.arma?{arma:e.arma}:{}),...(e.nivel!==undefined?{nivel:e.nivel}:{})}))]));}
 drawTool(ctx:CanvasRenderingContext2D,p:PlayerState){
  if(this.swing<=0)return;
  const k=1-this.swing/EFFECTS.golpe,angle=p.angle+1.5-k*2.8;
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);
  if(this.tool){ctx.rotate(Math.PI/4);drawSprite(ctx,`icon_${this.tool}`,24,10,.85);}
  else{ctx.fillStyle='#88755f';ctx.beginPath();ctx.arc(22,5,4,0,Math.PI*2);ctx.fill();}
  ctx.restore();
 }
 drawEffects(ctx:CanvasRenderingContext2D,cam:Camera,p:PlayerState){
  for(const particle of this.particles){ctx.globalAlpha=1-particle.t/.6;drawSprite(ctx,particle.kind,particle.x-cam.left,particle.y-cam.top,.12);}
  ctx.globalAlpha=1;
  for(const f of this.floaters){
   const x=f.x-cam.left,y=f.y-cam.top-f.t*35;
   ctx.save();ctx.globalAlpha=Math.min(1,(1.7-f.t)*2);ctx.fillStyle='#e9e4cf';ctx.font='bold 13px Georgia';ctx.fillText(`+1 ${ITEM_BY_ID[f.item]?.nome??f.item}`,x,y);ctx.restore();
   const k=Math.min(1,f.t/EFFECTS.itemVoo),ease=k*k;
   if(k<1)drawSprite(ctx,`icon_${f.item}`,x+(cam.w-90-x)*ease,y+(24-y)*ease-Math.sin(k*Math.PI)*50,.4);
  }
  if(this.heal>0){ctx.save();ctx.globalAlpha=this.heal/EFFECTS.cura;drawSprite(ctx,'icon_bandagem',p.x-cam.left,p.y-cam.top-35-(1-this.heal/EFFECTS.cura)*30,.5);ctx.fillStyle='#96c189';ctx.font='bold 16px Georgia';ctx.fillText('+50',p.x-cam.left+16,p.y-cam.top-40);ctx.restore();}
 }
}
