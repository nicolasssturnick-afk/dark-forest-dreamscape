import {
  AmbientLight,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  PointLight,
  Scene,
  SpotLight,
} from "three";
import { LIGHT } from "./config/player";
import type { GameMap } from "./map";

const DAY_SKY = new Color("#53605a");
const NIGHT_SKY = new Color("#687580");
const DAY_GROUND = new Color("#26291f");
const NIGHT_GROUND = new Color("#303a3d");

/** Luzes reais da cena; nenhuma máscara ou textura é usada. */
export class LightingRig {
  private readonly ambient = new AmbientLight("#9aa28e", 0.28);
  private readonly hemisphere = new HemisphereLight(DAY_SKY, DAY_GROUND, 1.15);
  private readonly sun = new DirectionalLight("#d8d2b5", 2.1);
  private readonly flashlight = new SpotLight("#f1e5bd", 52000, Math.max(600, LIGHT.flashlightRange * 1.65), LIGHT.flashlightAngle / 2, 0.72, 1.25);
  private readonly aura = new PointLight("#c8d0b5", 520, Math.max(400, LIGHT.playerAura * 3), 1.4);
  private readonly muzzle = new PointLight("#ffb33f", 0, 190, 1.4);
  private readonly torchLights: PointLight[] = [];

  constructor(private readonly scene: Scene) {
    this.sun.position.set(180, 420, 160);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -390;
    this.sun.shadow.camera.right = 390;
    this.sun.shadow.camera.top = 390;
    this.sun.shadow.camera.bottom = -390;
    this.sun.shadow.camera.near = 20;
    this.sun.shadow.camera.far = 1100;
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 1.2;
    this.flashlight.position.y = 38;
    this.aura.position.y = 24;
    this.muzzle.position.y = 34;
    for (let i = 0; i < 6; i++) this.torchLights.push(new PointLight("#ff8a32", 0, 245, 1.45));
    scene.add(
      this.ambient,
      this.hemisphere,
      this.sun,
      this.sun.target,
      this.flashlight,
      this.flashlight.target,
      this.aura,
      this.muzzle,
      ...this.torchLights,
    );
    scene.fog = new Fog("#182219", 760, 1400);
  }

  update(
    p: { x: number; y: number; angle: number },
    map: GameMap,
    t: number,
    night: number,
    extra: { x: number; y: number; r: number }[],
  ) {
    this.ambient.intensity = 0.65 - night * 0.18;
    this.hemisphere.intensity = 1.7 - night * 0.65;
    this.hemisphere.color.copy(DAY_SKY).lerp(NIGHT_SKY, night);
    this.hemisphere.groundColor.copy(DAY_GROUND).lerp(NIGHT_GROUND, night);
    this.sun.intensity = 2.4 - night * 2;
    this.sun.color.set(night > 0.45 ? "#8295b2" : "#d8d2b5");
    this.sun.position.set(p.x + 180, 420, p.y + 160);
    this.sun.target.position.set(p.x, 0, p.y);

    this.flashlight.intensity = 52000 + night * 65000;
    this.flashlight.position.set(p.x, 38, p.y);
    this.flashlight.target.position.set(
      p.x + Math.cos(p.angle) * 150,
      2,
      p.y + Math.sin(p.angle) * 150,
    );
    this.aura.intensity = 1100 + night * 900;
    this.aura.position.set(p.x, 24, p.y);

    const flash = extra[0];
    this.muzzle.intensity = flash ? 5200 * Math.min(1, flash.r / 170) : 0;
    if (flash) this.muzzle.position.set(flash.x, 34, flash.y);

    const nearest = [...map.torches]
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
      .slice(0, this.torchLights.length);
    for (let i = 0; i < this.torchLights.length; i++) {
      const light = this.torchLights[i];
      const torch = nearest[i];
      if (!light) continue;
      if (!torch) { light.intensity = 0; continue; }
      const flicker = 0.9 + 0.1 * Math.sin(t * 11 + i) * Math.sin(t * 7.3 + i);
      light.intensity = 2300 * flicker;
      light.distance = torch.radius;
      light.position.set(torch.x, 34, torch.y);
    }

    const fog = this.scene.fog;
    if (fog instanceof Fog) {
      fog.color.set("#182219").lerp(new Color("#070e16"), night);
      fog.near = 760;
      fog.far = 1400 - night * 100;
    }
    if (this.scene.background instanceof Color) this.scene.background.set("#263129").lerp(new Color("#050a10"), night);
  }

  dispose() {
    this.sun.shadow.dispose();
    this.scene.remove(
      this.ambient,
      this.hemisphere,
      this.sun,
      this.sun.target,
      this.flashlight,
      this.flashlight.target,
      this.aura,
      this.muzzle,
      ...this.torchLights,
    );
  }
}
