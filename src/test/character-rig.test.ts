import { describe, expect, it } from 'vitest';
import { BODY, JOINTS, StateBlender, BODY_STATES, solveTwoBone, legAngles } from '@/game/character/pose';
import { WEAPONS, gripFor } from '@/game/config/weapons';
import { ITEMS } from '@/game/config/items';
const v = () => ({ x: 0, y: 0, z: 0 });
const distance = (a: ReturnType<typeof v>, b: ReturnType<typeof v>) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
describe('Character articulation', () => {
 it('reaches a hand target with fixed upper and lower arm lengths', () => {
  const shoulder=v(), target={x:18,y:-4,z:3}, elbow=v(), hand=v();
  const bend=solveTwoBone(shoulder,target,{x:0,y:-1,z:1},BODY.braco,BODY.antebraco,elbow,hand);
  expect(distance(hand,target)).toBeLessThan(0.0001);
  expect(distance(shoulder,elbow)).toBeCloseTo(13,5); expect(distance(elbow,hand)).toBeCloseTo(12,5);
  expect(bend).toBeGreaterThanOrEqual(0); expect(bend).toBeLessThanOrEqual(2.5);
  expect(elbow.z).toBeGreaterThan(0);
 });
 it.each([{x:100,y:0,z:0},{x:0.01,y:0,z:0},{x:0,y:0,z:22}])('limits unreachable and folded targets $x $z',target=>{
  const elbow=v(),hand=v(),s=v();const bend=solveTwoBone(s,target,{x:0,y:0,z:1},13,12,elbow,hand);
  expect(bend).toBeGreaterThanOrEqual(0); expect(bend).toBeLessThanOrEqual(JOINTS.cotovelo.max);
  expect(distance(s,elbow)).toBeCloseTo(13,4);expect(distance(elbow,hand)).toBeCloseTo(12,4);
 });
 it.each(WEAPONS)('defines two distinct grips on $id',w=>{expect(w.empunhadura.principal).toHaveLength(3);expect(w.empunhadura.apoio).toHaveLength(3);expect(w.empunhadura.principal).not.toEqual(w.empunhadura.apoio);});
 it.each(ITEMS.filter(i=>i.ferramenta))('defines two grips for tool $id',i=>{const g=gripFor(i.id);expect(g.pose).toBe('ferramenta');expect(g.principal).not.toEqual(g.apoio);});
 it('always has finite normalized poses across every state transition',()=>{const b=new StateBlender();for(const s of BODY_STATES){for(let n=0;n<9;n++){const p=b.update(s,1/60);expect(Object.values(p).every(Number.isFinite)).toBe(true);expect(Object.values(b.weights).reduce((a,v)=>a+v,0)).toBeCloseTo(1,10);}expect(b.weights[s]).toBeGreaterThan(0.97);}});
 it('blends identically at 30 and 60 FPS',()=>{const a=new StateBlender(),b=new StateBlender();for(let n=0;n<6;n++)a.update('atacando',1/30);for(let n=0;n<12;n++)b.update('atacando',1/60);expect(a.posture.agachar).toBeCloseTo(b.posture.agachar,10);});
 it('knees only bend in one direction within their limit',()=>{const out={coxa:0,joelho:0};for(let n=0;n<120;n++){legAngles(n/10,1.4,out);expect(out.joelho).toBeGreaterThanOrEqual(0);expect(out.joelho).toBeLessThanOrEqual(2.3);}});
});

import { HumanRig } from '@/game/character/rig';
import { Combat } from '@/game/combat';
import { Survival } from '@/game/survival';
import { Vector3 } from 'three';
describe('Rendered hand attachments',()=>{
 it.each(WEAPONS)('keeps both hands on $id during an entire attack',w=>{
  const rig=new HumanRig({pele:'#baab8c',roupa:'#8c8975',calca:'#242521',botas:'#242521'}), c=new Combat(),s=new Survival();
  c.equip(w.id); const p={x:100,y:100,angle:0,walk:0,health:100,stamina:100,souls:0};
  rig.setWeapon(w.id,()=>{});
  rig.update(p,c,s,0,0); c.tryAttack(p);
  for(let n=1;n<40;n++){
   const t=n/60;if(c.anim)c.anim.t=t;
   rig.update(p,c,s,0,t);rig.group.updateMatrixWorld(true);
   for(const arm of rig.arms){const target=(arm.side>0?rig.gripMain:rig.gripSupport).getWorldPosition(new Vector3());const hand=arm.hand.getWorldPosition(new Vector3());expect(hand.distanceTo(target)).toBeLessThan(0.2);}
  }
 });
});
describe('Animation isolation',()=>{
 it.each(ITEMS.filter(i=>i.ferramenta))('keeps both hands on $id through the collection beat',tool=>{
  const r=new HumanRig({pele:'#baab8c',roupa:'#8c8975',calca:'#242521',botas:'#242521'}),c=new Combat(),s=new Survival();
  const p={x:100,y:100,angle:0,walk:0,health:100,stamina:100,souls:0};s.tool=tool.id;r.setWeapon(tool.id,()=>{});
  for(let n=0;n<27;n++){s.swing=0.45-n/60;r.update(p,c,s,0,n/60);r.group.updateMatrixWorld(true);for(const arm of r.arms){const t=(arm.side>0?r.gripMain:r.gripSupport).getWorldPosition(new Vector3());expect(arm.hand.getWorldPosition(new Vector3()).distanceTo(t)).toBeLessThan(0.2);}}
 });
 it('animates death after simulation time stops without changing player state',()=>{
  const r=new HumanRig({pele:'#baab8c',roupa:'#8c8975',calca:'#242521',botas:'#242521'}),c=new Combat(),s=new Survival();const p={x:100,y:100,angle:0,walk:0,health:0,stamina:42,souls:3},before={...p};
  r.setWeapon(c.weapon.id,()=>{});for(let n=0;n<60;n++)r.update(p,c,s,0,0,1/60);
  expect(r.group.rotation.z).toBeCloseTo(Math.PI/2);expect(p).toEqual(before);expect(c.time).toBe(0);
 });
});
