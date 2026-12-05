import { useEffect, useRef } from 'react';
import type { GameMap } from '@/game/map';
import { WORLD } from '@/game/config/world';
import { MANIFEST } from '@/game/config/manifest';
import { spriteImage } from '@/game/sprites';
export default function WorldMap({map,player}:{map:GameMap;player:{x:number;y:number;angle:number}}) {
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current;if(!canvas)return;
  const ctx=canvas.getContext('2d');if(!ctx)return;
  canvas.width=640;canvas.height=360;
  const scale=.19,ox=320-player.x*scale,oy=180-player.y*scale;
  ctx.fillStyle='#050707';ctx.fillRect(0,0,640,360);
  for(const cell of map.explored){const [cx,cy]=cell.split(',').map(Number);if(cx===undefined||cy===undefined)continue;const x=cx*WORLD.mapCell,y=cy*WORLD.mapCell;if(ox+x*scale < -WORLD.mapCell*scale||ox+x*scale>640||oy+y*scale < -WORLD.mapCell*scale||oy+y*scale>360)continue;ctx.fillStyle=WORLD.mapaCores[map.biome(x+32,y+32)];ctx.fillRect(ox+x*scale,oy+y*scale,WORLD.mapCell*scale+1,WORLD.mapCell*scale+1);}
  for(const point of Object.values(map.revealedObjects)){
   const id=point.kind==='chest'?'chest':`icon_${point.kind}`,image=spriteImage(id);
   if(image)ctx.drawImage(image,ox+point.x*scale-8,oy+point.y*scale-12,16,16);
   else {ctx.fillStyle='#ff00ff';ctx.font='8px monospace';ctx.fillText(MANIFEST[id]?.arquivo??id,ox+point.x*scale,oy+point.y*scale);}
  }
  ctx.save();ctx.translate(320,180);ctx.rotate(player.angle);ctx.fillStyle='#e8e0c3';ctx.beginPath();ctx.moveTo(9,0);ctx.lineTo(-6,-5);ctx.lineTo(-3,0);ctx.lineTo(-6,5);ctx.closePath();ctx.fill();ctx.restore();
 },[map,player]);
 return <canvas ref={ref} className="world-map" aria-label="Mapa explorado" />;
}
