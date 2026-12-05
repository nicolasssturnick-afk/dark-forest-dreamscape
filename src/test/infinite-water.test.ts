import { describe, expect, it } from 'vitest';
import { createTestMap, generateChunk, streamChunks, moveOnLand, resolveCollisions, reveal, inLoadedArea } from '@/game/map';
import { WORLD } from '@/game/config/world';
import { WATER } from '@/game/config/player';
import { ITEM_BY_ID } from '@/game/config/items';
import { LOOT } from '@/game/config/loot';
import { ENEMIES } from '@/game/config/enemies';
import { Combat, type Enemy } from '@/game/combat';
import { Survival } from '@/game/survival';
import { Camera } from '@/game/camera';
import { loadGame, writeGame, type SavedGame } from '@/game/save';

const player=()=>({x:10496,y:10496,angle:0,walk:0,health:100,stamina:100,souls:0});
function fixture(wet=false){
 const map=createTestMap();map.biome=()=>wet?'agua':'floresta';
 map.chunks.set('20,20',{key:'20,20',x:10240,y:10240,obstacles:[],chests:[],grass:[]});
 const combat=new Combat();combat.spawnTimer=1e6;
 return {map,combat,p:player(),cam:new Camera()};
}
function enemy(x=10560):Enemy{
 const def=ENEMIES['zumbi_comum'];if(!def)throw new Error('Missing enemy');
 return {def,x,y:10496,hp:def.vida,vx:0,vy:0,flash:0,atk:0,walk:0,angle:0};
}

describe('Infinite world',()=>{
 it('generates reproducibly at negative and formerly out-of-bounds coordinates',()=>{
  for(const [x,y] of [[-80,90],[10000,-7000]] as const){const a=generateChunk(x,y);expect(a).toEqual(generateChunk(x,y));expect(a.key).toBe(`${x},${y}`);expect(a.x).toBe(x*512);}
 });
 it('never clamps movement at the former world borders',()=>{
  const map=createTestMap();map.biome=()=> 'floresta';const p={x:-30000,y:90000};moveOnLand(map,p,-100,100,14);resolveCollisions(map,p,14);expect(p).toEqual({x:-30100,y:90100});
 });
 it('fills only a 30x30 window with at most one generation per call',()=>{
  const map=createTestMap();expect(WORLD.loadedSide).toBe(30);
  for(let i=0;i<905;i++){const before=map.chunks.size;streamChunks(map,-1024,40960,852,393,1);expect(map.chunks.size-before).toBeLessThanOrEqual(1);expect(map.chunks.size).toBeLessThanOrEqual(900);}
  expect(map.chunks.size).toBe(900);
  for(const chunk of map.chunks.values())expect(inLoadedArea(chunk.x,chunk.y,-1024,40960)).toBe(true);
 });
 it('does not simulate discarded-area resources during gradual eviction',()=>{
  const map=createTestMap();for(let i=0;i<5;i++)streamChunks(map,10240,10240,852,393,1);
  const before=map.chunks.size;streamChunks(map,100000,-100000,852,393,1);
  expect(map.chunks.size).toBe(before-1);expect(map.obstacles).toHaveLength(0);expect(map.chests).toHaveLength(0);expect(map.torches).toHaveLength(0);
 });
 it('restores harvested nodes after unloading and regenerating their region',()=>{
  const map=createTestMap();streamChunks(map,10240,10240,852,393,1);
  map.changes['spawn:tree']={hits:0,exhaustedDay:1};streamChunks(map,100000,100000,852,393,2);
  expect(map.chunks.has('20,20')).toBe(false);streamChunks(map,10240,10240,852,393,2);
  expect(map.obstacles.find(o=>o.id==='spawn:tree')?.hits).toBe(0);
 });
 it('reveals visited map cells without coordinate limits',()=>{
  const map=createTestMap();expect(map.explored.size).toBe(0);reveal(map,-64000,128000);
  expect(map.explored.has('-1000,2000')).toBe(true);expect(map.explored.has('160,160')).toBe(false);
 });
 it('roundtrips distant position, opened chest and resource changes',()=>{
  const saved:SavedGame={version:3,seed:WORLD.seed,player:{...player(),x:-100000,y:200000},seconds:10,slots:[null,null,null,null,null],explored:['-1563,3125'],revealedObjects:{},resources:{'-196,390:r0':{hits:0,exhaustedDay:1}},chests:{'-196,390:c0':[]},combat:{weaponIndex:0,mag:{},reserve:{},killed:0}};
  expect(writeGame(saved)).toBe(true);expect(loadGame()).toEqual(saved);
 });
 it('drops enemies outside the loaded window without advancing them',()=>{
  const {map,p,combat,cam}=fixture();const e=enemy(100000);combat.enemies=[e];combat.update(.05,p,map,cam);
  expect(combat.enemies).toHaveLength(0);expect(e.x).toBe(100000);expect(e.walk).toBe(0);
 });
});

describe('Water traversal',()=>{
 it('moves the player exactly 50% slower in water',()=>{
  const {map,p}=fixture(true);moveOnLand(map,p,170,0,14);expect(p.x).toBe(10496+85);expect(WATER.speed).toBe(.5);
 });
 it('moves zombies 50% slower in water',()=>{
  const dry=fixture(),wet=fixture(true),a=enemy(10400),b=enemy(10400);dry.combat.enemies=[a];wet.combat.enemies=[b];
  dry.combat.update(.05,dry.p,dry.map,dry.cam);wet.combat.update(.05,wet.p,wet.map,wet.cam);
  expect(b.x-10400).toBeCloseTo((a.x-10400)*.5,8);
 });
 it('blocks shooting without spending ammunition or stamina',()=>{
  const {map,p,combat}=fixture(true);combat.equip('pistola_9mm');const ammo=combat.mag['pistola_9mm'];combat.tryAttack(p,map);
  expect(combat.projectiles).toHaveLength(0);expect(combat.mag['pistola_9mm']).toBe(ammo);expect(p.stamina).toBe(100);
 });
 it('blocks melee attacks and pending land hits when entering water',()=>{
  const {map,p,combat,cam}=fixture();combat.tryAttack(p,map);expect(combat.pendingHits.length).toBeGreaterThan(0);
  map.biome=()=> 'agua';combat.update(1,p,map,cam);combat.cooldown=0;combat.tryAttack(p,map);
  expect(combat.pendingHits).toHaveLength(0);expect(combat.swings).toHaveLength(0);expect(combat.anim).toBeNull();
 });
 it('does not damage an underwater zombie with a land melee strike',()=>{
  const {map,p,combat,cam}=fixture();const e=enemy(p.x+20);combat.enemies=[e];map.biome=x=>x>p.x+10?'agua':'floresta';
  combat.pendingHits=[{at:0,w:combat.weapon,angle:0}];combat.update(.01,p,map,cam);expect(e.hp).toBe(60);expect(e.flash).toBe(0);
 });
 it('does not damage an underwater zombie with a projectile',()=>{
  const {map,p,combat,cam}=fixture();const e=enemy(p.x+40);combat.enemies=[e];map.biome=x=>x>p.x+10?'agua':'floresta';
  combat.projectiles=[{x:e.x,y:e.y,vx:0,vy:0,life:1,w:combat.weapon}];combat.update(.01,p,map,cam);expect(e.hp).toBe(60);
 });
 it('does not allow an underwater zombie to attack a dry player',()=>{
  const {map,p,combat,cam}=fixture();const e=enemy(p.x+20);combat.enemies=[e];map.biome=x=>x>p.x+10?'agua':'floresta';
  combat.update(.01,p,map,cam);expect(p.health).toBe(100);expect(e.atk).toBe(0);
 });
 it('protects the underwater player from a dry zombie',()=>{
  const {map,p,combat,cam}=fixture();const e=enemy(p.x+20);combat.enemies=[e];map.biome=x=>x<p.x+10?'agua':'floresta';
  combat.update(.01,p,map,cam);expect(p.health).toBe(100);expect(combat.hurt).toBe(0);
 });
 it('blocks gathering and chest interactions in water',()=>{
  const {map,p,combat}=fixture(true),s=new Survival(),chunk=generateChunk(20,20),node=chunk.obstacles.find(o=>o.id==='spawn:tree');if(!node)throw new Error('Missing node');
  node.x=p.x;node.y=p.y;map.obstacles=[node];s.target=node;s.held=true;s.progress=10;s.update(1,map,p,combat);s.interact();
  expect(node.hits).toBe(6);expect(s.inventory.count('madeira')).toBe(0);expect(s.target).toBeNull();expect(s.swing).toBe(0);
  map.chests=[{id:'wet',x:p.x,y:p.y,tipo:'comum',open:0}];s.update(.1,map,p,combat);s.interact();expect(s.activeChest).toBeNull();
 });
 it('still permits hits on dry land',()=>{
  const {map,p,combat,cam}=fixture();const e=enemy(p.x+20);combat.enemies=[e];combat.pendingHits=[{at:0,w:combat.weapon,angle:0}];combat.update(.01,p,map,cam);expect(e.hp).toBeLessThan(60);
 });
});

describe('No food or thirst items',()=>{
 it('removes water and canned food but retains the bandage',()=>{
  expect(ITEM_BY_ID['agua']).toBeUndefined();expect(ITEM_BY_ID['comida']).toBeUndefined();expect(ITEM_BY_ID['bandagem']?.cura).toBe(50);
 });
 it('removes water and food from every loot table',()=>{
  for(const table of Object.values(LOOT)){expect(table.opcoes.some(o=>o.item==='agua'||o.item==='comida')).toBe(false);expect(table.opcoes.some(o=>o.item==='bandagem')).toBe(true);}
 });
 it('cleans removed items from old inventories and opened chest saves',()=>{
  const saved:SavedGame={version:3,seed:WORLD.seed,player:player(),seconds:0,slots:[{item:'agua',qtd:1},{item:'comida',qtd:2},{item:'bandagem',qtd:1},null,null],explored:[],revealedObjects:{},resources:{},chests:{old:[{item:'agua',qtd:2},{item:'comida',qtd:1},{item:'bandagem',qtd:1}]},combat:{weaponIndex:0,mag:{},reserve:{},killed:0}};
  writeGame(saved);const loaded=loadGame();expect(loaded?.slots).toEqual([null,null,{item:'bandagem',qtd:1},null,null]);expect(loaded?.chests['old']).toEqual([{item:'bandagem',qtd:1}]);
 });
});