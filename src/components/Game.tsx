import { useEffect, useRef, useState } from 'react';
import { Backpack, Map, Pause, Play, X, Hammer, Hand, RotateCcw, Swords, Zap, RefreshCw, Crosshair } from 'lucide-react';
import { Engine, type HudState } from '@/game/engine';
import { Button } from '@/components/ui/button';
import { ITEM_BY_ID, RECIPES } from '@/game/config/items';
import { MANIFEST } from '@/game/config/manifest';
import WorldMap from './WorldMap';
function Icon({id}:{id:string}) {const def=MANIFEST[`icon_${id}`];return def?<img className="item-icon" src={def.url} alt=""/>:<span className="missing-icon">{id}.png</span>;}
export default function Game() {
 const ref=useRef<HTMLCanvasElement>(null),overlayRef=useRef<HTMLCanvasElement>(null),eng=useRef<Engine|null>(null);
 const [fps,setFps]=useState(0),[hud,setHud]=useState<HudState|null>(null),[showFps,setShowFps]=useState(false),[paused,setPaused]=useState(false),[resume,setResume]=useState(false);
 const [panel,setPanel]=useState<'bag'|'map'|'chest'|null>(null),[craft,setCraft]=useState(false),[selected,setSelected]=useState<number|null>(null);
 useEffect(()=>{if(!ref.current||!overlayRef.current)return;const e=new Engine(ref.current,overlayRef.current);e.onFps=setFps;e.onHud=setHud;eng.current=e;setResume(e.hasSave);setShowFps(localStorage.getItem('df_fps')==='1');return()=>e.destroy();},[]);
 const e=eng.current;
 const stop=(event:React.PointerEvent)=>event.stopPropagation();
 const close=()=>{setPanel(null);if(eng.current){eng.current.paused=false;eng.current.survival.held=false;}setSelected(null);};
 const open=(value:'bag'|'map'|'chest')=>{setPanel(value);if(eng.current){eng.current.paused=true;eng.current.attackHeld=false;eng.current.survival.held=false;eng.current.save();}};
 const togglePause=()=>{const value=!paused;setPaused(value);if(eng.current){eng.current.paused=value;eng.current.save();}};
 const goFull=()=>{if(!document.fullscreenElement)document.documentElement.requestFullscreen?.().catch(()=>{});};
 const update=()=>{if(eng.current)setHud(eng.current.hud());};
 const target=e?.survival.target;
 const chest=e?.survival.activeChest;
 const loot=chest?e?.survival.chests[chest.id]??[]:[];
 const slot=selected!==null?hud?.slots[selected]:null,def=slot?ITEM_BY_ID[slot.item]:null;
 return <div className="game-root" onPointerDown={goFull}>
  <canvas ref={ref} className="game-canvas" aria-label="Project DarkFlorest" />
  <canvas ref={overlayRef} className="game-canvas" style={{pointerEvents:'none'}} aria-hidden="true" />
  <div className="hud-bars">
   <div className="hud-bar"><div className="hud-fill hud-health" style={{width:`${(hud?.health??1)*100}%`}}/></div>
   <div className="hud-bar hud-bar-sm"><div className={`hud-fill hud-stamina ${hud?.exhausted?'hud-exhausted':''}`} style={{width:`${(hud?.stamina??1)*100}%`}}/></div>
   <div className="hud-souls"><span className="hud-soul-dot"/>{hud?.souls??0}<span className="hud-day">Dia {hud?.day??1} · {hud?.phase??'Manhã'}</span></div>
  </div>
  <div className="hud-top">
   {showFps&&<span className="hud-fps">{fps} FPS</span>}
   <Button variant="game" size="icon" className="hud-btn" onPointerDown={stop} onClick={()=>{const value=!showFps;setShowFps(value);localStorage.setItem('df_fps',value?'1':'0');}} aria-label="FPS">FPS</Button>
   <Button variant="game" size="icon" className="hud-btn" onPointerDown={stop} onClick={()=>open('map')} aria-label="Mapa"><Map/></Button>
   <Button variant="game" size="icon" className="hud-btn backpack-btn" onPointerDown={stop} onClick={()=>{setCraft(false);open('bag');}} aria-label="Mochila"><Backpack/></Button>
   <Button variant="game" size="icon" className="hud-btn" onPointerDown={stop} onClick={togglePause} aria-label="Pausa"><Pause/></Button>
  </div>
  <Button variant="game" className="weapon-btn" onPointerDown={stop} onClick={()=>e?.switchWeapon()} aria-label="Trocar arma"><span className="weapon-name">{hud?.weapon??''}</span>{hud?.ammo!=null&&<span className="weapon-ammo">{hud.reloading?'recarregando…':`${hud.ammo}/${hud.mag} · ${hud.reserve}`}</span>}<RefreshCw/></Button>
  <Button variant="game" className="act-btn act-attack" onPointerDown={event=>{stop(event);event.currentTarget.setPointerCapture(event.pointerId);if(e)e.attackHeld=true;}} onPointerUp={()=>{if(e)e.attackHeld=false;}} onPointerCancel={()=>{if(e)e.attackHeld=false;}} aria-label="Ataque"><Swords/></Button>
  {hud?.ammo!=null&&<Button variant="game" className="act-btn act-reload" onPointerDown={stop} onClick={()=>e?.reload()} aria-label="Recarregar"><RotateCcw/></Button>}
  <Button variant="game" className="act-btn act-dodge" onPointerDown={stop} onClick={()=>e?.dodge()} aria-label="Esquiva"><Zap/></Button>
  {hud?.target&&!panel&&<div className="interaction-wrap"><span>{hud.target}{target&&'hits' in target?` · ${target.hits}`:''}</span><Button variant="game" className="interaction-btn" onPointerDown={event=>{stop(event);event.currentTarget.setPointerCapture(event.pointerId);e?.survival.interact();if(e?.survival.activeChest&&target&&!('hits' in target))open('chest');}} onPointerUp={()=>{if(e)e.survival.held=false;}} onPointerCancel={()=>{if(e)e.survival.held=false;}} aria-label={hud.target}><Hand/></Button></div>}
  {hud?.message&&<div className="game-message" role="status">{hud.message}</div>}
  {panel&&<div className="game-sheet" onPointerDown={stop}>
   <header><h2>{panel==='map'?'Mapa':panel==='chest'?e?.survival.chestName():craft?'Fabricar':'Mochila'}</h2><div className="sheet-actions">{panel==='bag'&&<Button variant="game" size="icon" onClick={()=>{setCraft(!craft);setSelected(null);}} aria-label={craft?'Voltar à mochila':'Fabricar'}>{craft?<Backpack/>:<Hammer/>}</Button>}<Button variant="game" size="icon" onClick={close} aria-label="Fechar"><X/></Button></div></header>
   {panel==='map'&&e&&<WorldMap map={e.worldMap} player={{...e.player}}/>}
   {panel==='bag'&&!craft&&<><div className="inventory-grid">{Array.from({length:5},(_,i)=>{const item=hud?.slots[i];return <Button key={i} variant="game" className={`inventory-slot ${selected===i?'selected':''}`} onClick={()=>setSelected(i)} aria-label={item?`${ITEM_BY_ID[item.item]?.nome??item.item}, ${item.qtd}`:`Slot ${i+1} vazio`}>{item?<><Icon id={item.item}/><span className="slot-count">{item.qtd}</span>{item.dur!=null&&<span className="slot-dur">{item.dur}</span>}</>:<span className="slot-empty">{i+1}</span>}</Button>;})}</div>{slot&&<div className="item-detail"><div><h3>{def?.nome??slot.item}</h3>{slot.dur!=null&&<p>Durabilidade: {slot.dur}/{def?.durabilidade}</p>}{slot.raridade&&<p>{slot.raridade==='rara'?'Rara':'Comum'}</p>}</div><div className="sheet-actions">{(def?.cura||def?.municaoPara||def?.tipo==='arma')&&<Button variant="game" onClick={()=>{if(e&&selected!==null)e.survival.use(selected,e.player,e.combat);e?.save();update();}}>{def.tipo==='arma'?<Crosshair/>:<Hand/>}{def.tipo==='arma'?'Equipar':'Usar'}</Button>}<Button variant="game" onClick={()=>{if(e&&selected!==null)e.survival.inventory.slots[selected]=null;e?.save();update();setSelected(null);}}>Descartar</Button></div></div>}</>}
   {panel==='bag'&&craft&&<div className="recipe-grid">{RECIPES.map(recipe=><div className="recipe" key={recipe.resultado}><Icon id={recipe.resultado}/><div><h3>{ITEM_BY_ID[recipe.resultado]?.nome}</h3><p>{recipe.custo.map(c=>`${c.qtd} ${ITEM_BY_ID[c.item]?.nome} (${e?.survival.inventory.count(c.item)??0})`).join(' · ')}</p></div><Button variant="game" size="icon" disabled={!e?.survival.inventory.canCraft(recipe)} onClick={()=>{e?.survival.inventory.craft(recipe);e?.save();update();}} aria-label={`Fabricar ${ITEM_BY_ID[recipe.resultado]?.nome}`}><Hammer/></Button></div>)}</div>}
   {panel==='chest'&&<div className="loot-list">{loot.length===0?<p>Baú vazio</p>:loot.map((entry,i)=><div className="loot-row" key={i}><Icon id={entry.item??entry.arma??''}/><div><h3>{ITEM_BY_ID[entry.item??entry.arma??'']?.nome}</h3><p>{entry.qtd}{entry.arma?` · ${(entry.nivel??1)>1?'Rara':'Comum'}`:''}</p></div><Button variant="game" onClick={()=>{if(e)e.survival.take(i,e.combat);e?.save();update();}}>Pegar</Button></div>)}</div>}
  </div>}
  {paused&&!panel&&!resume&&<div className="overlay" onPointerDown={stop}><h2>PAUSADO</h2><Button variant="game" className="hud-btn-lg" onClick={togglePause}><Play/>Continuar</Button><span className="save-status">{hud?.saved?'Progresso salvo':'Salvamento indisponível'}</span></div>}
  {resume&&<div className="overlay" onPointerDown={stop}><h1>Project DarkFlorest</h1><Button variant="game" className="hud-btn-lg" onClick={()=>{e?.continueGame();setResume(false);update();}}><Play/>Continuar</Button><Button variant="game" onClick={()=>{e?.reset();e?.save();setResume(false);update();}}>Novo jogo</Button></div>}
  {hud?.dead&&!resume&&<div className="overlay overlay-death" onPointerDown={stop}><h2 className="death-title">VOCÊ MORREU</h2><p className="death-sub">Zumbis abatidos: {hud.killed} · Almas: {hud.souls}</p><Button variant="game" className="hud-btn-lg" onClick={()=>{e?.reset();e?.save();setPaused(false);update();}}>Reiniciar</Button></div>}
  <div className="rotate-warn"><div className="rotate-icon">⟳</div><p>Gire o celular para jogar deitado</p></div>
 </div>;
}
