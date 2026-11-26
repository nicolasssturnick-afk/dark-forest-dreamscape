import { useEffect, useRef, useState } from "react";
import { Engine } from "@/game/engine";

export default function Game() {
  const ref = useRef<HTMLCanvasElement>(null);
  const eng = useRef<Engine | null>(null);
  const [fps, setFps] = useState(0);
  const [showFps, setShowFps] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!ref.current) return;
    const e = new Engine(ref.current);
    e.onFps = setFps; eng.current = e;
    setShowFps(localStorage.getItem("df_fps") === "1");
    return () => e.destroy();
  }, []);

  const toggleFps = () => { const v = !showFps; setShowFps(v); localStorage.setItem("df_fps", v ? "1" : "0"); };
  const togglePause = () => { const v = !paused; setPaused(v); if (eng.current) eng.current.paused = v; };
  const goFull = () => {
    const d = document.documentElement;
    if (!document.fullscreenElement) d.requestFullscreen?.().then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.("landscape").catch(() => {})).catch(() => {});
  };

  return (
    <div className="game-root" onPointerDown={goFull}>
      <canvas ref={ref} className="game-canvas" />
      <div className="hud-bars">
        <div className="hud-bar"><div className="hud-fill hud-health" style={{ width: "100%" }} /></div>
        <div className="hud-bar hud-bar-sm"><div className="hud-fill hud-stamina" style={{ width: "100%" }} /></div>
      </div>
      <div className="hud-top">
        {showFps && <span className="hud-fps">{fps} FPS</span>}
        <button className="hud-btn" onPointerDown={(e) => { e.stopPropagation(); toggleFps(); }} aria-label="FPS">FPS</button>
        <button className="hud-btn" onPointerDown={(e) => e.stopPropagation()} aria-label="Mapa">◫</button>
        <button className="hud-btn" onPointerDown={(e) => { e.stopPropagation(); togglePause(); }} aria-label="Pausa">❚❚</button>
      </div>
      <button className="act-btn act-attack" onPointerDown={(e) => e.stopPropagation()} aria-label="Ataque">⚔</button>
      <button className="act-btn act-dodge" onPointerDown={(e) => e.stopPropagation()} aria-label="Esquiva">↯</button>
      {paused && <div className="overlay"><h2>PAUSADO</h2><button className="hud-btn-lg" onPointerDown={(e) => { e.stopPropagation(); togglePause(); }}>Continuar</button></div>}
      <div className="rotate-warn"><div className="rotate-icon">⟳</div><p>Gire o celular para jogar deitado</p></div>
    </div>
  );
}
