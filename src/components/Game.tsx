import { useEffect, useRef, useState } from "react";
import { Engine, type HudState } from "@/game/engine";

export default function Game() {
  const ref = useRef<HTMLCanvasElement>(null);
  const eng = useRef<Engine | null>(null);
  const [fps, setFps] = useState(0);
  const [hud, setHud] = useState<HudState | null>(null);
  const [showFps, setShowFps] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!ref.current) return;
    const e = new Engine(ref.current);
    e.onFps = setFps; e.onHud = setHud; eng.current = e;
    setShowFps(localStorage.getItem("df_fps") === "1");
    return () => e.destroy();
  }, []);

  const stop = (e: React.PointerEvent) => e.stopPropagation();
  const toggleFps = () => { const v = !showFps; setShowFps(v); localStorage.setItem("df_fps", v ? "1" : "0"); };
  const togglePause = () => { const v = !paused; setPaused(v); if (eng.current) eng.current.paused = v; };
  const goFull = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.("landscape").catch(() => {})).catch(() => {});
  };
  const setAttack = (v: boolean) => { if (eng.current) eng.current.attackHeld = v; };

  return (
    <div className="game-root" onPointerDown={goFull}>
      <canvas ref={ref} className="game-canvas" />
      <div className="hud-bars">
        <div className="hud-bar"><div className="hud-fill hud-health" style={{ width: `${(hud?.health ?? 1) * 100}%` }} /></div>
        <div className="hud-bar hud-bar-sm"><div className={`hud-fill hud-stamina ${hud?.exhausted ? "hud-exhausted" : ""}`} style={{ width: `${(hud?.stamina ?? 1) * 100}%` }} /></div>
        <div className="hud-souls"><span className="hud-soul-dot" />{hud?.souls ?? 0}</div>
      </div>
      <div className="hud-top">
        {showFps && <span className="hud-fps">{fps} FPS</span>}
        <button className="hud-btn" onPointerDown={(e) => { stop(e); toggleFps(); }} aria-label="FPS">FPS</button>
        <button className="hud-btn" onPointerDown={stop} aria-label="Mapa">◫</button>
        <button className="hud-btn" onPointerDown={(e) => { stop(e); togglePause(); }} aria-label="Pausa">❚❚</button>
      </div>
      <button className="weapon-btn" onPointerDown={(e) => { stop(e); eng.current?.switchWeapon(); }} aria-label="Trocar arma">
        <span className="weapon-name">{hud?.weapon ?? ""}</span>
        {hud?.ammo != null && <span className="weapon-ammo">{hud.reloading ? "recarregando…" : `${hud.ammo}/${hud.mag} · ${hud.reserve}`}</span>}
        <span className="weapon-hint">⇄ trocar</span>
      </button>
      <button className="act-btn act-attack" onPointerDown={(e) => { stop(e); setAttack(true); }} onPointerUp={() => setAttack(false)} onPointerCancel={() => setAttack(false)} onPointerLeave={() => setAttack(false)} aria-label="Ataque">⚔</button>
      {hud?.ammo != null && <button className="act-btn act-reload" onPointerDown={(e) => { stop(e); eng.current?.reload(); }} aria-label="Recarregar">⟲</button>}
      <button className="act-btn act-dodge" onPointerDown={(e) => { stop(e); eng.current?.dodge(); }} aria-label="Esquiva">↯</button>
      {paused && <div className="overlay"><h2>PAUSADO</h2><button className="hud-btn-lg" onPointerDown={(e) => { stop(e); togglePause(); }}>Continuar</button></div>}
      {hud?.dead && (
        <div className="overlay overlay-death">
          <h2 className="death-title">VOCÊ MORREU</h2>
          <p className="death-sub">Zumbis abatidos: {hud.killed} · Almas: {hud.souls}</p>
          <button className="hud-btn-lg" onPointerDown={(e) => { stop(e); eng.current?.reset(); setHud(eng.current?.hud() ?? null); }}>Reiniciar</button>
        </div>
      )}
      <div className="rotate-warn"><div className="rotate-icon">⟳</div><p>Gire o celular para jogar deitado</p></div>
    </div>
  );
}
