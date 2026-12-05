import { WORLD } from './config/world';
import { RESOURCES, BIOME_SPAWNS } from './config/resources';
import { fbm, mulberry, hashInt } from './noise';
import { WATER } from './config/player';
export type Biome = 'floresta' | 'pedreira' | 'agua';
export interface Obstacle { kind: 'tree' | 'rock'; x: number; y: number; r: number; seed: number; id: string; resource: string; sprite: string; hits: number; maxHits: number; flash: number; fall: number; exhaustedDay: number | null }
export interface Torch { x: number; y: number; radius: number }
export interface Chest { id: string; x: number; y: number; tipo: 'comum' | 'medio'; open: number }
export interface Detail { x: number; y: number; s: number; sprite: string }
export interface Chunk { key: string; x: number; y: number; obstacles: Obstacle[]; chests: Chest[]; grass: Detail[] }
export interface ResourceChange { hits: number; exhaustedDay: number | null }
export interface GameMap { obstacles: Obstacle[]; torches: Torch[]; grass: Detail[]; chests: Chest[]; chunks: Map<string, Chunk>; changes: Record<string, ResourceChange>; explored: Set<string>; revealedObjects: Record<string, { x: number; y: number; kind: string }>; biome(x: number,y: number): Biome }
export function quarryBlend(x: number, y: number) { return Math.max(0, Math.min(1, (fbm(WORLD.seed + 99, x / WORLD.biomas.pedreiraEscala, y / WORLD.biomas.pedreiraEscala) - WORLD.biomas.pedreiraLimite + .07) / .14)); }
export function biomeAt(x: number,y: number): Biome {
  const center = WORLD.spawn;
  if (Math.hypot(x-center,y-center) < WORLD.spawnClear) return 'floresta';
  const b=WORLD.biomas;
  const lake=fbm(WORLD.seed + 7,x/b.lagoEscala,y/b.lagoEscala);
  const river=Math.abs(fbm(WORLD.seed + 31,x/b.rioEscala,y/b.rioEscala)-.5);
  if(lake>b.lagoLimite || river<b.rioLargura) return 'agua';
  return quarryBlend(x,y)>.5 ? 'pedreira' : 'floresta';
}
export function generateChunk(cx: number,cy: number): Chunk {
  const size=WORLD.chunkSize, rng=mulberry(hashInt(WORLD.seed,cx,cy));
  const key=`${cx},${cy}`, obstacles: Obstacle[]=[], chests: Chest[]=[], grass: Detail[]=[];
  const center=WORLD.spawn;
  for(let i=0;i<WORLD.tentativasPorChunk;i++) {
    const x=cx*size+35+rng()*(size-70),y=cy*size+35+rng()*(size-70);
    const biome=biomeAt(x,y); if(biome==='agua'||Math.hypot(x-center,y-center)<85) continue;
    const weights=BIOME_SPAWNS[biome], total=Object.values(weights).reduce((a,b)=>a+b,0);
    let pick=rng()*total; const resource=Object.keys(weights).find(id=>(pick-=weights[id]??0)<=0) ?? 'arvore';
    const def=RESOURCES[resource]; if(!def) continue;
    const r=def.raio[0]+rng()*(def.raio[1]-def.raio[0]);
    if(obstacles.some(o=>Math.hypot(o.x-x,o.y-y)<o.r+r+22)) continue;
    const seed=rng(),maxHits=def.usos[0]+Math.floor(rng()*(def.usos[1]-def.usos[0]+1));
    obstacles.push({ id:`${key}:r${i}`,kind:def.forma==='arvore'?'tree':'rock',x,y,r,seed,resource,sprite:def.sprites?.[Math.floor(seed*(def.sprites?.length??1))]??resource,hits:maxHits,maxHits,flash:0,fall:0,exhaustedDay:null });
  }
  for(let i=0;i<32;i++) {
    const x=cx*size+rng()*size,y=cy*size+rng()*size;
    if(biomeAt(x,y)==='agua') continue;
    const sprites=['grass','leaves','bones','twigs'];
    grass.push({x,y,s:.55+rng()*.5,sprite:sprites[Math.floor(rng()*sprites.length)]??'grass'});
  }
  for(let i=0;i<3;i++) {
    if(rng()>.3) continue;
    const x=cx*size+60+rng()*(size-120),y=cy*size+60+rng()*(size-120);
    if(biomeAt(x,y)==='agua'||obstacles.some(o=>Math.hypot(o.x-x,o.y-y)<o.r+45)) continue;
    chests.push({id:`${key}:c${i}`,x,y,tipo:rng()<.25?'medio':'comum',open:0});
  }
  // Fixed seed landmarks make the first clearing playable, never grant free inventory.
  if(cx===Math.floor(WORLD.spawn/size) && cy===Math.floor(WORLD.spawn/size)) {
    const def=RESOURCES['arvore'];
    if(def) obstacles.push({id:'spawn:tree',kind:'tree',x:center+108,y:center,r:22,seed:.1,resource:'arvore',sprite:'dead_tree',hits:6,maxHits:6,flash:0,fall:0,exhaustedDay:null});
    obstacles.push({id:'spawn:twigs',kind:'rock',x:center+55,y:center+70,r:9,seed:.1,resource:'graveto',sprite:'twigs',hits:3,maxHits:3,flash:0,fall:0,exhaustedDay:null});
    chests.push({id:'spawn:chest',x:center-80,y:center+20,tipo:'comum',open:0});
  }
  return {key,x:cx*size,y:cy*size,obstacles,chests,grass};
}
export function createTestMap(): GameMap {
  const center=WORLD.spawn;
  return {obstacles:[],torches:[{x:center+180,y:center-60,radius:230}],grass:[],chests:[],chunks:new Map(),changes:{},explored:new Set(),revealedObjects:{},biome:biomeAt};
}
// Prioritize the nearest chunks; no synchronous bulk generation on startup.
const chunkOffsets = Array.from({length: WORLD.loadedSide ** 2}, (_, i) => ({
  dx: i % WORLD.loadedSide - WORLD.loadedSide / 2,
  dy: Math.floor(i / WORLD.loadedSide) - WORLD.loadedSide / 2,
})).sort((a,b)=>Math.max(Math.abs(a.dx),Math.abs(a.dy))-Math.max(Math.abs(b.dx),Math.abs(b.dy)) || a.dx*a.dx+a.dy*a.dy-b.dx*b.dx-b.dy*b.dy);
export function inLoadedArea(x: number, y: number, px: number, py: number) {
  const size=WORLD.chunkSize,half=WORLD.loadedSide/2;
  const dx=Math.floor(x/size)-Math.floor(px/size),dy=Math.floor(y/size)-Math.floor(py/size);
  return dx>=-half && dx<half && dy>=-half && dy<half;
}
export function chunkLoaded(map: GameMap,x: number,y: number) {return map.chunks.has(`${Math.floor(x/WORLD.chunkSize)},${Math.floor(y/WORLD.chunkSize)}`);}
export function inWater(map: GameMap,p: {x:number;y:number}) {return map.biome(p.x,p.y)==='agua';}
export function streamChunks(map: GameMap,x: number,y: number,w: number,h: number,day: number) {
  const size=WORLD.chunkSize,cx=Math.floor(x/size),cy=Math.floor(y/size);
  // One chunk operation per frame, even after a long jump; old data is inert until evicted.
  let evicted=false;
  for(const [key,chunk] of map.chunks) if(!inLoadedArea(chunk.x,chunk.y,x,y)){map.chunks.delete(key);evicted=true;break;}
  if(!evicted && map.chunks.size<WORLD.loadedSide**2) for(const {dx,dy} of chunkOffsets){
    const gx=cx+dx,gy=cy+dy,key=`${gx},${gy}`;
    if(!map.chunks.has(key)){map.chunks.set(key,generateChunk(gx,gy));break;}
  }
  map.obstacles=[];map.grass=[];map.chests=[];
  const torch={x:WORLD.spawn+180,y:WORLD.spawn-60,radius:230};
  map.torches=inLoadedArea(torch.x,torch.y,x,y)&&chunkLoaded(map,torch.x,torch.y)?[torch]:[];
  // Only the local play area is simulated. Distant chunks hold deterministic data.
  const radius=Math.max(2,Math.ceil(Math.hypot(w,h)/size/2)+1);
  for(const chunk of map.chunks.values()) {
    if(!inLoadedArea(chunk.x,chunk.y,x,y)||Math.abs(chunk.x/size-cx)>radius||Math.abs(chunk.y/size-cy)>radius)continue;
    for(const o of chunk.obstacles) {
      const change=map.changes[o.id],def=RESOURCES[o.resource];
      if(change) {
        if(change.exhaustedDay!==null && day>=change.exhaustedDay+(def?.reapareceDias??3)) {delete map.changes[o.id];o.hits=o.maxHits;o.exhaustedDay=null;o.fall=0;}
        else {o.hits=change.hits;o.exhaustedDay=change.exhaustedDay;}
      }
      map.obstacles.push(o);
    }
    map.grass.push(...chunk.grass);map.chests.push(...chunk.chests);
  }
}
export function reveal(map: GameMap,x: number,y: number) {
  const size=WORLD.mapCell,cx=Math.floor(x/size),cy=Math.floor(y/size);
  for(let dx=-2;dx<=2;dx++) for(let dy=-2;dy<=2;dy++) if(dx*dx+dy*dy<=5) map.explored.add(`${cx+dx},${cy+dy}`);
  for(const o of map.obstacles) if(Math.hypot(o.x-x,o.y-y)<180 && ['ferro','carvao','quartzo'].includes(o.resource)) map.revealedObjects[o.id]={x:o.x,y:o.y,kind:o.resource};
  for(const c of map.chests) if(Math.hypot(c.x-x,c.y-y)<180) map.revealedObjects[c.id]={x:c.x,y:c.y,kind:'chest'};
}
export function walkable(_map: GameMap,x: number,y: number,_r: number) {
  return Number.isFinite(x)&&Number.isFinite(y);
}
export function moveOnLand(map: GameMap,p: {x: number;y: number},dx: number,dy: number,r: number) {
  // Slow the frame that enters the water as well as frames already inside it.
  const slow=inWater(map,p)||map.biome(p.x+dx,p.y+dy)==='agua'?WATER.speed:1;
  if(walkable(map,p.x+dx*slow,p.y+dy*slow,r)){p.x+=dx*slow;p.y+=dy*slow;}
}
export function resolveCollisions(map: GameMap,p: {x: number;y: number},radius: number) {
  for(const o of map.obstacles) {
    const def=RESOURCES[o.resource];if(o.hits<=0||!def?.colide)continue;
    const cr=o.kind==='tree'?o.r*.45:o.r,dx=p.x-o.x,dy=p.y-o.y,d=Math.hypot(dx,dy),min=cr+radius;
    if(d<min) {p.x=o.x+(d>.0001?dx/d:1)*min;p.y=o.y+(d>.0001?dy/d:0)*min;}
  }
}
