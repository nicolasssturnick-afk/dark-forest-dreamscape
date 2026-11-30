import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  ACESFilmicToneMapping,
  TetrahedronGeometry,
  Vector3,
  WebGLRenderer,
} from "three";
import type { Camera } from "./camera";
import { biomeAt, type GameMap, type Obstacle } from "./map";
import { WORLD } from "./config/world";
import { EFFECTS } from "./config/animations";
import { hash2 } from "./noise";
import { ITEM_BY_ID } from "./config/items";
import { createCharacterRig, createChestRig, createWeaponModel, solid, type CharacterRig, type ChestRig } from "./sprites";
import { LightingRig } from "./lighting";
import type { Combat, Enemy, PlayerState } from "./combat";
import type { Survival } from "./survival";

interface PartSpec {
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
  matrix: Matrix4;
}

function part(
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  position: [number, number, number],
  scale: [number, number, number] = [1, 1, 1],
  rotation: [number, number, number] = [0, 0, 0],
): PartSpec {
  const matrix = new Matrix4().compose(
    new Vector3(...position),
    new Quaternion().setFromEuler(new Euler(...rotation)),
    new Vector3(...scale),
  );
  return { geometry, material, matrix };
}

class InstanceBatch {
  readonly meshes: InstancedMesh[] = [];
  private count = 0;
  private readonly matrix = new Matrix4();
  private readonly tint = new Color();

  constructor(scene: Scene, specs: PartSpec[], private readonly capacity = 1400, shadows = true) {
    for (const spec of specs) {
      const mesh = new InstancedMesh(spec.geometry, spec.material, capacity);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      this.meshes.push(mesh);
    }
  }

  begin() { this.count = 0; }

  add(base: Matrix4, flash = 0) {
    if (this.count >= this.capacity) return;
    for (const mesh of this.meshes) {
      const spec = partSpecs.get(mesh);
      if (!spec) continue;
      this.matrix.multiplyMatrices(base, spec.matrix);
      mesh.setMatrixAt(this.count, this.matrix);
      this.tint.setRGB(flash > 0 ? 2.2 : 1, flash > 0 ? 1.8 : 1, flash > 0 ? 1.35 : 1);
      mesh.setColorAt(this.count, this.tint);
    }
    this.count++;
  }

  end() {
    for (const mesh of this.meshes) {
      mesh.count = this.count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}

const partSpecs = new WeakMap<InstancedMesh, PartSpec>();

function makeBatch(scene: Scene, specs: PartSpec[], shadows = true) {
  const batch = new InstanceBatch(scene, specs, 1400, shadows);
  for (let i = 0; i < batch.meshes.length; i++) {
    const mesh = batch.meshes[i], spec = specs[i];
    if (mesh && spec) partSpecs.set(mesh, spec);
  }
  return batch;
}

function treeSpecs(variant: string): PartSpec[] {
  const trunk = solid(variant === "dead_tree" || variant === "broken_tree" ? "#493a2c" : "#503722");
  if (variant === "pine") {
    return [
      part(new CylinderGeometry(4, 6, 48, 7), trunk, [0, 24, 0]),
      part(new ConeGeometry(25, 48, 8), solid("#263b29"), [0, 55, 0]),
      part(new ConeGeometry(20, 42, 8), solid("#304632"), [0, 76, 0]),
      part(new ConeGeometry(14, 34, 7), solid("#354b35"), [0, 94, 0]),
    ];
  }
  if (variant === "dead_tree" || variant === "broken_tree") {
    const height = variant === "broken_tree" ? 47 : 67;
    return [
      part(new CylinderGeometry(3.5, 6, height, 7), trunk, [0, height / 2, 0]),
      part(new CylinderGeometry(2, 3.5, 34, 6), trunk, [9, height * 0.67, 0], [1, 1, 1], [0, 0, -0.85]),
      part(new CylinderGeometry(1.5, 3, 28, 6), trunk, [-8, height * 0.78, 3], [1, 1, 1], [0.35, 0, 0.9]),
    ];
  }
  return [
    part(new CylinderGeometry(4.5, 7, 49, 8), trunk, [0, 24.5, 0]),
    part(new SphereGeometry(23, 9, 7), solid("#30452d"), [-9, 58, 1], [1.05, 0.9, 1]),
    part(new SphereGeometry(25, 9, 7), solid("#3a5033"), [10, 63, 0], [1, 0.9, 1]),
    part(new SphereGeometry(21, 8, 6), solid("#42573a"), [0, 80, -3], [1, 0.85, 1]),
  ];
}

function rockSpecs(variant: string): PartSpec[] {
  const colors: Record<string, [string, string]> = {
    rock: ["#55564f", "#686961"], rock_alt: ["#494b47", "#60615a"],
    coal: ["#393a38", "#111312"], iron: ["#514943", "#b06c48"], quartz: ["#55565a", "#d9dde2"],
  };
  const [base, vein] = colors[variant] ?? ["#55564f", "#686961"];
  const specs = [part(new DodecahedronGeometry(18, 0), solid(base), [0, 13, 0], [1.15, 0.8, 1])];
  if (variant === "coal" || variant === "iron" || variant === "quartz") {
    specs.push(part(new IcosahedronGeometry(6, 0), solid(vein, vein, variant === "quartz" ? 0.18 : 0), [7, 23, 3], [1.1, 0.55, 0.8]));
  }
  return specs;
}

function createBatches(scene: Scene) {
  const batches = new Map<string, InstanceBatch>();
  for (const id of ["oak", "pine", "dead_tree", "broken_tree"]) batches.set(id, makeBatch(scene, treeSpecs(id)));
  for (const id of ["rock", "rock_alt", "coal", "iron", "quartz"]) batches.set(id, makeBatch(scene, rockSpecs(id)));
  batches.set("shrub", makeBatch(scene, [
    part(new SphereGeometry(14, 8, 6), solid("#35482e"), [-6, 12, 0], [1, 0.8, 1]),
    part(new SphereGeometry(13, 8, 6), solid("#405337"), [7, 13, 2], [1, 0.85, 1]),
  ]));
  batches.set("shrub_dry", makeBatch(scene, [
    part(new ConeGeometry(13, 25, 7), solid("#5a5035"), [0, 12, 0]),
    part(new ConeGeometry(9, 21, 6), solid("#665b3d"), [8, 10, 2], [1, 1, 1], [0, 0, -0.35]),
  ]));
  batches.set("twigs", makeBatch(scene, [
    part(new CylinderGeometry(1.4, 1.8, 25, 6), solid("#6b4c2e"), [0, 3, 0], [1, 1, 1], [Math.PI / 2, 0, 0.7]),
    part(new CylinderGeometry(1.2, 1.6, 20, 6), solid("#765536"), [3, 3, 1], [1, 1, 1], [Math.PI / 2, 0, -0.65]),
  ], false));
  batches.set("stump", makeBatch(scene, [part(new CylinderGeometry(7, 9, 13, 8), solid("#513924"), [0, 6.5, 0])]));
  batches.set("rubble", makeBatch(scene, [
    part(new DodecahedronGeometry(7, 0), solid("#484943"), [-6, 5, 0]),
    part(new DodecahedronGeometry(5, 0), solid("#5a5a52"), [6, 4, 3]),
  ]));
  batches.set("leaves", makeBatch(scene, [part(new ConeGeometry(11, 4, 7), solid("#3c462c"), [0, 2, 0])], false));
  batches.set("detail:grass", makeBatch(scene, [part(new ConeGeometry(4, 15, 5), solid("#46563a"), [0, 7, 0])], false));
  batches.set("detail:leaves", makeBatch(scene, [part(new ConeGeometry(8, 2.5, 7), solid("#4a4a30"), [0, 1, 0])], false));
  batches.set("detail:twigs", makeBatch(scene, [part(new CylinderGeometry(1, 1.4, 18, 5), solid("#62503a"), [0, 2, 0], [1, 1, 1], [Math.PI / 2, 0, 0.5])], false));
  batches.set("detail:bones", makeBatch(scene, [part(new CylinderGeometry(1.5, 1.5, 16, 6), solid("#b0aa92"), [0, 2, 0], [1, 1, 1], [Math.PI / 2, 0, 0.8])], false));
  return batches;
}

function syncPool<T, U extends Object3D>(
  scene: Scene,
  pool: U[],
  items: T[],
  create: () => U,
  update: (object: U, item: T, index: number) => void,
) {
  while (pool.length < items.length) { const object = create(); pool.push(object); scene.add(object); }
  for (let i = 0; i < pool.length; i++) {
    const object = pool[i], item = items[i];
    if (!object) continue;
    (object as Object3D).visible = item !== undefined;
    if (item !== undefined) update(object, item, i);
  }
}

function disposeObject(object: Object3D) {
  object.traverse((child: Object3D) => {
    if (child instanceof Mesh) child.geometry.dispose();
  });
}

export class WorldRenderer {
  readonly scene = new Scene();
  private readonly gl: WebGLRenderer;
  private readonly lighting: LightingRig;
  private readonly batches: Map<string, InstanceBatch>;
  private readonly ground = new Map<string, Mesh>();
  private groundSignature = "";
  private readonly groundMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  private readonly playerRig = createCharacterRig("#78644d", "#40392e");
  private readonly enemies = new Map<Enemy, CharacterRig>();
  private readonly chests = new Map<string, ChestRig>();
  private readonly torches: Group[] = [];
  private readonly projectiles: Mesh[] = [];
  private readonly swings: Mesh[] = [];
  private readonly wisps: Mesh[] = [];
  private readonly shells: Mesh[] = [];
  private readonly magazines: Mesh[] = [];
  private readonly particles: Mesh[] = [];
  private readonly floaters: Mesh[] = [];
  private readonly heal = new Group();
  private readonly baseMatrix = new Matrix4();
  private readonly quaternion = new Quaternion();
  private readonly position = new Vector3();
  private readonly scale = new Vector3();
  private ready = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.gl = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    this.gl.outputColorSpace = SRGBColorSpace;
    this.gl.toneMapping = ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.18;
    this.gl.shadowMap.enabled = true;
    this.scene.background = new Color("#263129");
    this.lighting = new LightingRig(this.scene);
    this.batches = createBatches(this.scene);
    this.scene.add(this.playerRig.group);
    const healMaterial = solid("#b8d7aa", "#6b9d61", 0.5);
    const h1 = new Mesh(new BoxGeometry(18, 5, 5), healMaterial);
    const h2 = new Mesh(new BoxGeometry(5, 18, 5), healMaterial);
    this.heal.add(h1, h2);
    this.heal.visible = false;
    this.scene.add(this.heal);
  }

  resize(w: number, h: number, dpr: number) {
    this.gl.setPixelRatio(dpr);
    this.gl.setSize(w, h, false);
  }

  render(
    map: GameMap,
    cam: Camera,
    p: PlayerState,
    combat: Combat,
    survival: Survival,
    moving: number,
    t: number,
    shakeX: number,
    shakeY: number,
  ) {
    cam.syncView(shakeX, shakeY);
    this.syncGround(map);
    this.syncResources(map, cam, t);
    this.syncChests(map);
    this.syncTorches(map, t);
    this.updatePlayer(p, combat, survival, moving);
    this.updateEnemies(combat.enemies);
    this.syncEffects(p, combat, survival);
    this.lighting.update(p, map, t, survival.day.night, combat.lights());
    this.gl.render(this.scene, cam.view);
    if (!this.ready) { this.ready = true; this.canvas.dataset["sceneReady"] = "true"; }
  }

  private syncGround(map: GameMap) {
    const signature = [...map.chunks.keys()].sort().join("|");
    if (signature === this.groundSignature) return;
    this.groundSignature = signature;
    for (const mesh of this.ground.values()) { this.scene.remove(mesh); mesh.geometry.dispose(); }
    this.ground.clear();
    for (const chunk of map.chunks.values()) {
      const segments = 12;
      const geometry = new PlaneGeometry(WORLD.chunkSize, WORLD.chunkSize, segments, segments);
      geometry.rotateX(-Math.PI / 2);
      const positions = geometry.getAttribute("position");
      const colors = new Float32Array(positions.count * 3);
      const color = new Color();
      for (let i = 0; i < positions.count; i++) {
        const wx = chunk.x + WORLD.chunkSize / 2 + positions.getX(i);
        const wy = chunk.y + WORLD.chunkSize / 2 + positions.getZ(i);
        const biome = biomeAt(wx, wy);
        const palette = biome === "agua" ? WORLD.cores.agua : biome === "pedreira" ? WORLD.cores.pedreira : WORLD.cores.floresta;
        const h = hash2(WORLD.seed + 17, Math.round(wx), Math.round(wy));
        color.set(palette[Math.min(palette.length - 1, Math.floor(h * palette.length))] ?? palette[0] ?? "#1c2216");
        color.multiplyScalar(1.35 + h * 0.45);
        colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b;
      }
      geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
      const mesh = new Mesh(geometry, this.groundMaterial);
      mesh.position.set(chunk.x + WORLD.chunkSize / 2, -2, chunk.y + WORLD.chunkSize / 2);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.ground.set(chunk.key, mesh);
    }
  }

  private syncResources(map: GameMap, cam: Camera, t: number) {
    for (const batch of this.batches.values()) batch.begin();
    for (const o of map.obstacles) {
      if (Math.hypot(o.x - cam.x, o.y - cam.y) > 980) continue;
      let id = o.sprite;
      if (o.hits <= 0 && !(o.kind === "tree" && o.fall < EFFECTS.tombar)) {
        id = o.kind === "tree" ? "stump" : o.resource === "graveto" || o.resource === "arbusto" ? "leaves" : "rubble";
      }
      const batch = this.batches.get(id);
      if (!batch) continue;
      const baseScale = o.kind === "tree" ? o.r / 22 : o.resource === "graveto" ? o.r / 9 : o.resource === "arbusto" ? o.r / 15 : o.r / 18;
      this.position.set(o.x, o.kind === "tree" && o.hits <= 0 ? 0 : 0, o.y);
      const fall = o.kind === "tree" && o.hits <= 0 && o.fall < EFFECTS.tombar ? o.fall / EFFECTS.tombar * 1.35 : 0;
      const sway = o.hits > 0 && o.kind === "tree" ? Math.sin(t * 1.2 + o.seed * 9) * 0.012 : 0;
      this.quaternion.setFromEuler(new Euler(fall, o.seed * Math.PI * 2, sway));
      this.scale.setScalar(baseScale);
      this.baseMatrix.compose(this.position, this.quaternion, this.scale);
      batch.add(this.baseMatrix, o.flash);
    }
    for (const g of map.grass) {
      if (Math.hypot(g.x - cam.x, g.y - cam.y) > 760) continue;
      const batch = this.batches.get(`detail:${g.sprite}`);
      if (!batch) continue;
      this.position.set(g.x, 0, g.y);
      this.quaternion.setFromEuler(new Euler(0, g.x * 0.17, Math.sin(t * 0.8 + g.x) * 0.025));
      this.scale.setScalar(g.s);
      this.baseMatrix.compose(this.position, this.quaternion, this.scale);
      batch.add(this.baseMatrix);
    }
    for (const batch of this.batches.values()) batch.end();
  }

  private syncChests(map: GameMap) {
    const active = new Set(map.chests.map((chest) => chest.id));
    for (const [id, rig] of this.chests) if (!active.has(id)) { this.scene.remove(rig.group); this.chests.delete(id); }
    for (const chest of map.chests) {
      let rig = this.chests.get(chest.id);
      if (!rig) { rig = createChestRig(); this.chests.set(chest.id, rig); this.scene.add(rig.group); }
      rig.group.position.set(chest.x, 0, chest.y);
      rig.group.rotation.y = chest.tipo === "medio" ? 0.35 : -0.15;
      rig.lid.rotation.x = -chest.open * 1.45;
    }
  }

  private syncTorches(map: GameMap, t: number) {
    syncPool(this.scene, this.torches, map.torches, () => {
      const group = new Group();
      const pole = new Mesh(new CylinderGeometry(2.5, 3.5, 36, 7), solid("#4b3422"));
      pole.position.y = 18;
      pole.castShadow = true;
      const flame = new Mesh(new ConeGeometry(7, 20, 8), solid("#ff9b36", "#ff6b18", 2.4));
      flame.name = "flame";
      flame.position.y = 45;
      group.add(pole, flame);
      return group;
    }, (group, torch, index) => {
      group.position.set(torch.x, 0, torch.y);
      const flame = group.getObjectByName("flame");
      flame?.scale.set(1 + Math.sin(t * 13 + index) * 0.08, 1 + Math.sin(t * 11 + index) * 0.13, 1);
    });
  }

  private setWeapon(rig: CharacterRig, id: string) {
    if (rig.weaponId === id) return;
    if (rig.weapon) { rig.weaponSocket.remove(rig.weapon.group); disposeObject(rig.weapon.group); }
    rig.weapon = createWeaponModel(id);
    rig.weaponId = id;
    rig.weaponSocket.add(rig.weapon.group);
  }

  private updatePlayer(p: PlayerState, combat: Combat, survival: Survival, moving: number) {
    const rig = this.playerRig;
    const walk = Math.sin(p.walk) * moving;
    rig.group.position.set(p.x, Math.abs(Math.sin(p.walk)) * moving * 1.2, p.y);
    rig.group.rotation.y = -p.angle;
    rig.leftLeg.rotation.z = walk * 0.55;
    rig.rightLeg.rotation.z = -walk * 0.55;
    rig.skinMaterial.color.set(combat.hurt > 0.15 ? "#b04030" : "#78644d");
    rig.clothMaterial.color.set(combat.hurt > 0.15 ? "#792b25" : "#40392e");

    const harvesting = survival.swing > 0;
    this.setWeapon(rig, harvesting ? survival.tool ?? "hand" : combat.weapon.id);
    let offset = 0.08 + walk * 0.04;
    let relativeAngle = 0;
    if (harvesting) {
      const k = 1 - survival.swing / EFFECTS.golpe;
      offset = 1.5 - k * 2.8;
    } else if (combat.anim) {
      const a = combat.anim;
      const half = (a.w.arco ?? 90) * Math.PI / 360;
      relativeAngle = a.angle - p.angle;
      if (a.t < a.prep) offset = 0.9 + (half + 0.3 - 0.9) * (1 - Math.pow(1 - a.t / Math.max(0.001, a.prep), 2));
      else if (a.t < a.prep + 0.2) {
        const k = (a.t - a.prep) / 0.2;
        offset = half + 0.3 - (2 * half + 0.3) * (1 - Math.pow(1 - k, 2));
      } else offset = -half + (0.9 + half) * (a.t - a.prep - 0.2) / 0.15;
    }
    rig.rightArm.rotation.y = -(relativeAngle + offset);
    rig.rightArm.rotation.z = combat.reloadT > 0 ? Math.sin((1 - combat.reloadT / combat.reloadDur) * Math.PI) * 0.55 : walk * 0.08;
    const twoHands = harvesting || combat.weapon.duasMaos;
    rig.leftArm.rotation.y = twoHands ? -(relativeAngle + offset) : -walk * 0.16;
    rig.leftArm.rotation.z = twoHands ? -0.18 : walk * 0.3;
    rig.weaponSocket.position.x = 24 - (combat.recoil > 0 ? combat.recoil / 0.12 * 5 : 0);
    if (rig.weapon) {
      rig.weapon.flash.visible = combat.muzzle > 0 && combat.weapon.tipo === "fogo";
      if (rig.weapon.flash.visible) {
        const k = combat.muzzle / 0.07;
        rig.weapon.flash.scale.setScalar(Math.max(0.2, k));
        rig.weapon.flash.rotation.x = combat.time * 31;
      }
    }
  }

  private updateEnemies(enemies: Enemy[]) {
    const active = new Set(enemies);
    for (const [enemy, rig] of this.enemies) if (!active.has(enemy)) {
      this.scene.remove(rig.group);
      disposeObject(rig.group);
      this.enemies.delete(enemy);
    }
    for (const enemy of enemies) {
      let rig = this.enemies.get(enemy);
      if (!rig) {
        rig = createCharacterRig(enemy.def.corPele, enemy.def.corRoupa);
        this.enemies.set(enemy, rig);
        this.scene.add(rig.group);
      }
      const lunge = enemy.atk > enemy.def.intervaloAtaque - 0.2 ? 7 : 0;
      rig.group.position.set(enemy.x + Math.cos(enemy.angle) * lunge, 0, enemy.y + Math.sin(enemy.angle) * lunge);
      rig.group.rotation.y = -enemy.angle;
      const walk = Math.sin(enemy.walk);
      rig.leftLeg.rotation.z = walk * 0.5;
      rig.rightLeg.rotation.z = -walk * 0.5;
      rig.leftArm.rotation.z = -walk * 0.12;
      rig.rightArm.rotation.z = walk * 0.12;
      rig.leftArm.rotation.y = -0.12;
      rig.rightArm.rotation.y = 0.12;
      rig.skinMaterial.color.set(enemy.flash > 0 ? "#f4ead8" : enemy.def.corPele);
      rig.clothMaterial.color.set(enemy.flash > 0 ? "#ffffff" : enemy.def.corRoupa);
    }
  }

  private syncEffects(p: PlayerState, combat: Combat, survival: Survival) {
    syncPool(this.scene, this.projectiles, combat.projectiles,
      () => new Mesh(new SphereGeometry(2.3, 6, 5), solid("#ffe6a1", "#ffc44f", 2.5)),
      (mesh, pr) => mesh.position.set(pr.x, 31, pr.y));
    syncPool(this.scene, this.swings, combat.swings, () => {
      const geometry = new RingGeometry(0.82, 1, 28, 1, -1, 2);
      geometry.rotateX(-Math.PI / 2);
      const material = new MeshBasicMaterial({ color: "#e6dfcd", transparent: true, opacity: 0.35, side: DoubleSide, depthWrite: false });
      const mesh = new Mesh(geometry, material);
      mesh.renderOrder = 3;
      return mesh;
    }, (mesh, swing) => {
      const arc = (swing.w.arco ?? 90) * Math.PI / 180;
      if (mesh.userData["arc"] !== arc) {
        mesh.geometry.dispose();
        mesh.geometry = new RingGeometry(0.82, 1, 28, 1, -arc / 2, arc);
        mesh.geometry.rotateX(-Math.PI / 2);
        mesh.userData["arc"] = arc;
      }
      mesh.position.set(swing.x, 4, swing.y);
      mesh.rotation.y = -swing.angle;
      mesh.scale.setScalar(swing.w.alcance);
      (mesh.material as MeshBasicMaterial).opacity = 0.35 * (1 - swing.t / 0.18);
    });
    syncPool(this.scene, this.wisps, combat.wisps,
      () => new Mesh(new SphereGeometry(5, 7, 6), new MeshBasicMaterial({ color: "#a9d9ff", transparent: true })),
      (mesh, wisp) => {
        const k = wisp.t / 1.2;
        mesh.position.set(wisp.x + Math.sin(wisp.t * 8) * 5, 18 + k * 55, wisp.y);
        mesh.scale.setScalar(Math.max(0.1, 1 - k));
        (mesh.material as MeshBasicMaterial).opacity = 0.8 * (1 - k);
      });
    syncPool(this.scene, this.shells, combat.shells,
      () => new Mesh(new BoxGeometry(4, 2, 2), solid("#c9a24a")),
      (mesh, shell) => { mesh.position.set(shell.x, 2, shell.y); mesh.rotation.y = shell.rot; });
    syncPool(this.scene, this.magazines, combat.mags,
      () => new Mesh(new BoxGeometry(6, 3, 4), solid("#292b2b")),
      (mesh, mag) => {
        const k = Math.min(1, mag.t * 4);
        mesh.position.set(mag.x + Math.cos(mag.rot + 2) * 12 * k, 2, mag.y + Math.sin(mag.rot + 2) * 12 * k);
        mesh.rotation.y = mag.rot + k * 2;
      });
    syncPool(this.scene, this.particles, survival.particles,
      () => new Mesh(new TetrahedronGeometry(2.4, 0), solid("#6b694b")),
      (mesh, particle) => {
        mesh.position.set(particle.x, 9 + particle.t * 22, particle.y);
        mesh.rotation.set(particle.t * 8, particle.t * 11, 0);
        mesh.scale.setScalar(Math.max(0.05, 1 - particle.t / 0.6));
        mesh.material = solid(particle.kind === "leaves" ? "#52613b" : particle.kind === "icon_ferro" ? "#b0704a" : "#77776d");
      });
    syncPool(this.scene, this.floaters, survival.floaters,
      () => new Mesh(new BoxGeometry(7, 7, 7), solid("#d8cfb5")),
      (mesh, floater) => {
        mesh.position.set(floater.x, 30 + floater.t * 28, floater.y);
        mesh.rotation.y = floater.t * 4;
        mesh.scale.setScalar(Math.max(0.1, Math.min(1, (1.7 - floater.t) * 2)));
        mesh.material = solid(ITEM_BY_ID[floater.item]?.cor ?? "#d8cfb5");
      });
    this.heal.visible = survival.heal > 0;
    if (this.heal.visible) {
      this.heal.position.set(p.x, 78 + (1 - survival.heal / EFFECTS.cura) * 28, p.y);
      this.heal.rotation.y = -p.angle;
      this.heal.scale.setScalar(Math.max(0.1, survival.heal / EFFECTS.cura));
    }
  }

  dispose() {
    this.lighting.dispose();
    this.scene.traverse((object: Object3D) => {
      if (object instanceof Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) material.dispose();
      }
    });
    this.groundMaterial.dispose();
    this.gl.dispose();
    this.canvas.removeAttribute("data-scene-ready");
  }
}

/** Os analógicos continuam em Canvas 2D, separados do mundo WebGL. */
export function drawStick(ctx: CanvasRenderingContext2D, s: { active: boolean; ox: number; oy: number; dx: number; dy: number }, fx: number, fy: number, R: number) {
  const ox = s.active ? s.ox : fx, oy = s.active ? s.oy : fy;
  ctx.strokeStyle = "rgba(220,210,190,0.25)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(ox, oy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = s.active ? "rgba(220,210,190,0.35)" : "rgba(220,210,190,0.15)";
  ctx.beginPath(); ctx.arc(ox + s.dx * R, oy + s.dy * R, R * 0.42, 0, Math.PI * 2); ctx.fill();
}
