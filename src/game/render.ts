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
import { quarryBlend, biomeAt, inWater, inLoadedArea, type GameMap, type Obstacle } from "./map";
import { WORLD } from "./config/world";
import { WATER } from "./config/player";
import { EFFECTS } from "./config/animations";
import { fbm, hash2 } from "./noise";
import { ITEM_BY_ID } from "./config/items";
import { createCharacterRig, createChestRig, solid, textured, surfaceTextures, terrainHeight, pathBlend, disposeSurfaces, type CharacterRig, type ChestRig } from "./sprites";
import { HumanRig } from "./character/rig";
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
  const trunk = textured("bark", "#8a7b65");
  if (variant === "pine") {
    return [
      part(new CylinderGeometry(3, 7, 48, 9), trunk, [0, 24, 0]),
      part(new ConeGeometry(25, 48, 8), textured("grass", "#263b29"), [0, 55, 0]),
      part(new ConeGeometry(20, 42, 8), textured("grass", "#304632"), [0, 76, 0]),
      part(new ConeGeometry(14, 34, 7), textured("grass", "#354b35"), [0, 94, 0]),
    ];
  }
  if (variant === "dead_tree" || variant === "broken_tree") {
    const height = variant === "broken_tree" ? 47 : 67;
    return [
      part(new CylinderGeometry(2.5, 7, height, 9), trunk, [0, height / 2, 0]),
      part(new CylinderGeometry(2, 3.5, 34, 6), trunk, [9, height * 0.67, 0], [1, 1, 1], [0, 0, -0.85]),
      part(new CylinderGeometry(1.5, 3, 28, 6), trunk, [-8, height * 0.78, 3], [1, 1, 1], [0.35, 0, 0.9]),
    ];
  }
  return [
    part(new CylinderGeometry(3.5, 8, 49, 9), trunk, [0, 24.5, 0], [1, 1, 1], [0.05, 0, -0.12]),
    part(new CylinderGeometry(2, 4, 32, 7), trunk, [8, 46, 0], [1, 1, 1], [0, 0, -0.65]),
    part(new SphereGeometry(23, 9, 7), textured("grass", "#30452d"), [-9, 58, 1], [1.05, 0.9, 1]),
    part(new SphereGeometry(25, 9, 7), textured("grass", "#3a5033"), [10, 63, 0], [1, 0.9, 1]),
    part(new SphereGeometry(13, 8, 6), textured("grass", "#6b5444"), [-23, 53, 8], [1.1, .65, 1]),
    part(new SphereGeometry(15, 8, 6), textured("grass", "#536047"), [23, 70, -10], [1, .75, 1]),
    part(new SphereGeometry(21, 8, 6), textured("grass", "#42573a"), [0, 80, -3], [1, 0.85, 1]),
  ];
}

function rockSpecs(variant: string): PartSpec[] {
  const colors: Record<string, [string, string]> = {
    rock: ["#55564f", "#686961"], rock_alt: ["#494b47", "#60615a"],
    coal: ["#393a38", "#111312"], iron: ["#514943", "#b06c48"], quartz: ["#55565a", "#d9dde2"],
  };
  const [base, vein] = colors[variant] ?? ["#55564f", "#686961"];
  const specs = [part(new DodecahedronGeometry(18, 1), textured("stone", base), [0, 13, 0], [1.15, 0.8, 1])];
  if (variant === "coal" || variant === "iron" || variant === "quartz") {
    specs.push(part(new IcosahedronGeometry(6, 0), textured("stone", vein), [7, 23, 3], [1.1, 0.55, 0.8]));
  }
  return specs;
}

function createBatches(scene: Scene) {
  const batches = new Map<string, InstanceBatch>();
  for (const id of ["oak", "pine", "dead_tree", "broken_tree"]) batches.set(id, makeBatch(scene, treeSpecs(id)));
  for (const id of ["rock", "rock_alt", "coal", "iron", "quartz"]) batches.set(id, makeBatch(scene, rockSpecs(id)));
  batches.set("shrub", makeBatch(scene, [
    part(new SphereGeometry(14, 8, 6), textured("grass", "#35482e"), [-6, 12, 0], [1, 0.8, 1]),
    part(new SphereGeometry(13, 8, 6), textured("grass", "#405337"), [7, 13, 2], [1, 0.85, 1]),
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
  batches.set("detail:pebbles", makeBatch(scene, [
    part(new DodecahedronGeometry(3, 0), textured("stone"), [0, 2, 0], [1.4, .65, 1]),
    part(new DodecahedronGeometry(2, 0), textured("stone", "#737b71"), [5, 1, 3]),
  ], false));
  batches.set("detail:log", makeBatch(scene, [
    part(new CylinderGeometry(4, 5, 48, 8), textured("bark"), [0, 5, 0], [1, 1, 1], [0, 0, Math.PI / 2]),
  ], false));
  batches.set("quarry:block", makeBatch(scene, [
    part(new BoxGeometry(25, 24, 22, 2, 2, 2), textured("stone"), [0, 12, 0]),
    part(new DodecahedronGeometry(7, 0), textured("stone", "#6b736d"), [18, 4, 8]),
  ], false));
  batches.set("water:foam", makeBatch(scene, [part(new RingGeometry(17, 20, 16), new MeshStandardMaterial({ color: "#879a97", transparent: true, opacity: .28, depthWrite: false, side: DoubleSide, roughness: .65 }), [0, 0, 0], [1, 1, 1], [-Math.PI / 2, 0, 0])], false));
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
  private readonly groundMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  private readonly waterMaterial = new MeshStandardMaterial({ color: "#243a3e", roughness: .18, metalness: .35, transparent: true, opacity: .8 });
  private readonly water = new Map<string, Mesh>();
  private readonly waterTime = { value: 0 };
  private readonly playerRig = new HumanRig({ pele: "#baab8c", roupa: "#8c8975", calca: "#242521", botas: "#242521" });
  private playerFrameTime = 0;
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
  private readonly ripples: Mesh[] = [];
  private readonly splashes: Mesh[] = [];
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
    const dirt = surfaceTextures("dirt"), forest = surfaceTextures("forest"), leaves = surfaceTextures("leaves"), rocky = surfaceTextures("rocky"), mud = surfaceTextures("mud");
    this.groundMaterial.map = dirt.map;
    this.groundMaterial.bumpMap = dirt.bump;
    this.groundMaterial.bumpScale = .3;
    this.groundMaterial.onBeforeCompile = (shader: any) => {
      shader.uniforms["forestMap"] = { value: forest.map };
      shader.uniforms["leavesMap"] = { value: leaves.map };
      shader.uniforms["rockyMap"] = { value: rocky.map };
      shader.uniforms["mudMap"] = { value: mud.map };
      shader.vertexShader = "attribute vec4 zone; varying vec4 vZone; varying vec3 terrainPosition;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvZone = zone; terrainPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      shader.fragmentShader = "varying vec4 vZone; varying vec3 terrainPosition; uniform sampler2D forestMap; uniform sampler2D leavesMap; uniform sampler2D rockyMap; uniform sampler2D mudMap;\n" + shader.fragmentShader.replace("#include <map_fragment>", `
        vec2 uvGround = terrainPosition.xz / 150.0;
        vec4 dirtColor = texture2D(map, uvGround);
        vec4 forestColor = mix(texture2D(forestMap, uvGround), texture2D(leavesMap, uvGround * 1.3), smoothstep(.35, .75, vZone.w));
        vec4 rockyColor = texture2D(rockyMap, uvGround);
        vec4 mudColor = texture2D(mudMap, uvGround);
        // zone.x = forest, zone.y = quarry stone, zone.z = shore mud, remainder = path dirt
        vec4 ground = mix(dirtColor, forestColor, vZone.x);
        ground = mix(ground, rockyColor, vZone.y);
        ground = mix(ground, mudColor, vZone.z);
        diffuseColor *= ground;
      `);
    };
    this.waterMaterial.onBeforeCompile = (shader: any) => {
      shader.uniforms["waterTime"] = this.waterTime;
      shader.vertexShader = "uniform float waterTime;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.y += sin(position.x * .055 + waterTime * 1.6) * .65 + cos(position.z * .08 + waterTime) * .45;");
    };
    this.scene.add(this.playerRig.group);
    const healMaterial = solid("#b8d7aa", "#6b9d61", 0.5);
    const h1 = new Mesh(new BoxGeometry(18, 5, 5), healMaterial);
    const h2 = new Mesh(new BoxGeometry(5, 18, 5), healMaterial);
    this.heal.add(h1, h2);
    this.heal.visible = false;
    this.scene.add(this.heal);
  }

  resize(w: number, h: number, dpr: number) {
    this.gl.setPixelRatio(Math.min(2, dpr));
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
    this.waterTime.value = t;
    this.syncGround(map,cam);
    this.syncResources(map, cam, t);
    this.syncChests(map);
    this.syncTorches(map, t);
    const frameTime = performance.now() / 1000;
    const visualDt = this.playerFrameTime ? Math.min(0.05, frameTime - this.playerFrameTime) : 0;
    this.playerFrameTime = frameTime;
    this.playerRig.setWeapon(survival.swing > 0 ? survival.tool ?? "hand" : combat.weapon.id, disposeObject);
    this.playerRig.update(p, combat, survival, moving, t, visualDt);
    this.applyWaterPose(this.playerRig.group,p,map,WATER.playerNeck,visualDt,t);
    this.updateEnemies(combat.enemies,map,visualDt,t);
    this.syncWaterEffects(map,p,combat.enemies,t,moving);
    this.syncEffects(p, combat, survival);
    this.lighting.update(p, map, t, survival.day.night, combat.lights());
    this.gl.render(this.scene, cam.view);
    if (!this.ready) { this.ready = true; this.canvas.dataset["sceneReady"] = "true"; }
  }

  private syncGround(map: GameMap,cam: Camera) {
    // The 30x30 data cache is not a 30x30 GPU scene.
    const nearby=[...map.chunks.values()].filter(chunk=>inLoadedArea(chunk.x,chunk.y,cam.x,cam.y)&&Math.hypot(chunk.x+WORLD.chunkSize/2-cam.x,chunk.y+WORLD.chunkSize/2-cam.y)<1400).sort((a,b)=>Math.hypot(a.x+256-cam.x,a.y+256-cam.y)-Math.hypot(b.x+256-cam.x,b.y+256-cam.y));
    const active = new Set(nearby.map(chunk=>chunk.key));
    for (const [key, mesh] of this.ground) if (!active.has(key)) {
      this.scene.remove(mesh); mesh.geometry.dispose(); this.ground.delete(key);
      const water = this.water.get(key);
      if (water) { this.scene.remove(water); water.geometry.dispose(); this.water.delete(key); }
    }
    for (const chunk of nearby) {
      if (this.ground.has(chunk.key)) continue;
      const segments = 24, step = WORLD.chunkSize / segments;
      const geometry = new PlaneGeometry(WORLD.chunkSize, WORLD.chunkSize, segments, segments);
      geometry.rotateX(-Math.PI / 2);
      const positions = geometry.getAttribute("position"), uvs = geometry.getAttribute("uv");
      const colors = new Float32Array(positions.count * 3), zones = new Float32Array(positions.count * 4), color = new Color();
      const waterVertices: number[] = [];
      for (let i = 0; i < positions.count; i++) {
        const wx = chunk.x + WORLD.chunkSize / 2 + positions.getX(i), wy = chunk.y + WORLD.chunkSize / 2 + positions.getZ(i);
        positions.setY(i, terrainHeight(wx, wy));
        uvs.setXY(i, wx / 120, wy / 120);
        const q = quarryBlend(wx, wy), path = pathBlend(wx, wy);
        let shore = 0;
        for (const [dx, dy] of [[34, 0], [-34, 0], [0, 34], [0, -34], [0, 0]] as const) if (biomeAt(wx + dx, wy + dy) === "agua") shore = 1;
        zones[i * 4] = 1 - Math.min(1, path * 1.4); zones[i * 4 + 1] = q; zones[i * 4 + 2] = shore * (1 - q * .5);
        zones[i * 4 + 3] = fbm(WORLD.seed + 401, wx / 260, wy / 260);
        color.set("#ffffff");
        color.multiplyScalar(.82 + hash2(17, Math.round(wx), Math.round(wy)) * .18);
        colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b;
      }
      for (let x = 0; x < segments; x++) for (let y = 0; y < segments; y++) {
        const wx = chunk.x + x * step, wy = chunk.y + y * step;
        if (biomeAt(wx + step / 2, wy + step / 2) !== "agua") continue;
        waterVertices.push(wx, -5, wy, wx, -5, wy + step, wx + step, -5, wy, wx + step, -5, wy, wx, -5, wy + step, wx + step, -5, wy + step);
      }
      geometry.setAttribute("color", new Float32BufferAttribute(colors, 3)); geometry.setAttribute("zone", new Float32BufferAttribute(zones, 4)); geometry.computeVertexNormals();
      const mesh = new Mesh(geometry, this.groundMaterial);
      mesh.position.set(chunk.x + WORLD.chunkSize / 2, 0, chunk.y + WORLD.chunkSize / 2); mesh.receiveShadow = true;
      this.scene.add(mesh); this.ground.set(chunk.key, mesh);
      if (waterVertices.length) {
        const waterGeometry = new BufferGeometry();
        waterGeometry.setAttribute("position", new Float32BufferAttribute(waterVertices, 3)); waterGeometry.computeVertexNormals();
        const waterMesh = new Mesh(waterGeometry, this.waterMaterial); this.scene.add(waterMesh); this.water.set(chunk.key, waterMesh);
      }
      break; // one new terrain mesh per frame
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
      this.position.set(o.x, terrainHeight(o.x, o.y), o.y);
      const fall = o.kind === "tree" && o.hits <= 0 && o.fall < EFFECTS.tombar ? o.fall / EFFECTS.tombar * 1.35 : 0;
      const sway = o.hits > 0 && o.kind === "tree" ? Math.sin(t * 1.2 + o.seed * 9) * 0.012 : 0;
      this.quaternion.setFromEuler(new Euler(fall, o.seed * Math.PI * 2, sway));
      this.scale.setScalar(baseScale);
      this.baseMatrix.compose(this.position, this.quaternion, this.scale);
      batch.add(this.baseMatrix, o.flash);
    }
    for (const g of map.grass) {
      if (Math.hypot(g.x - cam.x, g.y - cam.y) > 600) continue;
      const batch = this.batches.get(`detail:${g.sprite}`);
      if (!batch) continue;
      this.position.set(g.x, terrainHeight(g.x, g.y), g.y);
      this.quaternion.setFromEuler(new Euler(0, g.x * 0.17, Math.sin(t * 0.8 + g.x) * 0.025));
      this.scale.setScalar(g.s);
      this.baseMatrix.compose(this.position, this.quaternion, this.scale);
      batch.add(this.baseMatrix);
      const variation = hash2(311, Math.round(g.x), Math.round(g.y));
      const pebble = this.batches.get(variation < .12 ? "detail:log" : "detail:pebbles");
      this.position.set(g.x + 11, terrainHeight(g.x + 11, g.y + 8), g.y + 8);
      this.baseMatrix.compose(this.position, this.quaternion, this.scale); pebble?.add(this.baseMatrix);
      if (quarryBlend(g.x, g.y) > .58 && variation > .38) {
        const block = this.batches.get("quarry:block");
        for (let level = 0; level < 1 + Math.floor(variation * 3); level++) {
          this.position.set(g.x, terrainHeight(g.x, g.y) + level * 21 * g.s, g.y);
          this.scale.set(g.s * (1.1 - level * .12), g.s, g.s * (1.1 - level * .12));
          this.baseMatrix.compose(this.position, this.quaternion, this.scale); block?.add(this.baseMatrix);
        }
      }
    }
    for (const o of map.obstacles) {
      if (o.kind !== "rock" || Math.hypot(o.x - cam.x, o.y - cam.y) > 600) continue;
      if (biomeAt(o.x + 25, o.y) !== "agua" && biomeAt(o.x, o.y + 25) !== "agua") continue;
      this.position.set(o.x, -3.7, o.y); this.quaternion.setFromEuler(new Euler()); this.scale.setScalar(.85 + Math.sin(t + o.seed * 8) * .08);
      this.baseMatrix.compose(this.position, this.quaternion, this.scale); this.batches.get("water:foam")?.add(this.baseMatrix);
    }
    for (const batch of this.batches.values()) batch.end();
  }

  private syncChests(map: GameMap) {
    const active = new Set(map.chests.map((chest) => chest.id));
    for (const [id, rig] of this.chests) if (!active.has(id)) { this.scene.remove(rig.group); disposeObject(rig.group); this.chests.delete(id); }
    for (const chest of map.chests) {
      let rig = this.chests.get(chest.id);
      if (!rig) { rig = createChestRig(); this.chests.set(chest.id, rig); this.scene.add(rig.group); }
      rig.group.position.set(chest.x, terrainHeight(chest.x, chest.y), chest.y);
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
      group.position.set(torch.x, terrainHeight(torch.x, torch.y), torch.y);
      const flame = group.getObjectByName("flame");
      flame?.scale.set(1 + Math.sin(t * 13 + index) * 0.08, 1 + Math.sin(t * 11 + index) * 0.13, 1);
    });
  }

  private updateEnemies(enemies: Enemy[],map:GameMap,dt:number,t:number) {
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
        const eyeMaterial = new MeshBasicMaterial({ color: Math.random() < .5 ? "#82f58b" : "#ff6057", fog: false, toneMapped: false });
        for (const z of [-3.6, 3.6]) {
          const eye = new Mesh(new SphereGeometry(1.7, 6, 4), eyeMaterial);
          eye.position.set(7.4, 2, z); rig.head.add(eye);
        }
        this.enemies.set(enemy, rig);
        this.scene.add(rig.group);
      }
      const lunge = !inWater(map,enemy) && enemy.atk > enemy.def.intervaloAtaque - 0.2 ? 7 : 0;
      rig.group.position.set(enemy.x + Math.cos(enemy.angle) * lunge, terrainHeight(enemy.x, enemy.y), enemy.y + Math.sin(enemy.angle) * lunge);
      this.applyWaterPose(rig.group,enemy,map,WATER.enemyNeck,dt,t);
      rig.group.rotation.y = -enemy.angle;
      const walk = Math.sin(enemy.walk);
      rig.leftLeg.rotation.z = walk * 0.5;
      rig.rightLeg.rotation.z = -walk * 0.5;
      rig.leftArm.rotation.z = -walk * 0.12;
      rig.rightArm.rotation.z = walk * 0.12;
      rig.leftArm.rotation.y = -0.12;
      rig.rightArm.rotation.y = 0.12;
      rig.skinMaterial.color.set(enemy.flash > 0 ? "#f4ead8" : enemy.def.corPele).lerp(new Color("#c0c5ad"), .32);
      rig.clothMaterial.color.set(enemy.flash > 0 ? "#ffffff" : enemy.def.corRoupa).lerp(new Color("#8e998b"), .25);
    }
  }

  private applyWaterPose(group:Group,p:{x:number;y:number},map:GameMap,neck:number,dt:number,t:number){
    const previous=Number(group.userData["immersion"]??0),target=inWater(map,p)?1:0;
    const immersion=previous+(target-previous)*(1-Math.exp(-WATER.transition*dt));
    group.userData["immersion"]=immersion;
    const ground=terrainHeight(p.x,p.y),submerged=WATER.surface-neck+Math.sin(t*2.5+p.x*.01)*.7;
    group.position.y+=(submerged-ground)*immersion;
  }

  private syncWaterEffects(map:GameMap,p:PlayerState,enemies:Enemy[],t:number,moving:number){
    const swimmers=[{x:p.x,y:p.y,walk:p.walk,moving},...enemies.map(e=>({x:e.x,y:e.y,walk:e.walk,moving:1}))].filter(e=>inWater(map,e));
    syncPool(this.scene,this.ripples,swimmers,()=>{
      const g=new RingGeometry(.88,1,24);g.rotateX(-Math.PI/2);
      return new Mesh(g,new MeshBasicMaterial({color:WORLD.mapaCores.agua,transparent:true,opacity:.45,side:DoubleSide,depthWrite:false}));
    },(mesh,e)=>{
      const phase=(t*1.5+e.walk*.05)%1;
      mesh.position.set(e.x,WATER.surface+1.5,e.y);mesh.scale.set(12+phase*28,1,10+phase*22);
      (mesh.material as MeshBasicMaterial).color.set("#9aadaa");(mesh.material as MeshBasicMaterial).opacity=(1-phase)*.5;
    });
    const drops=swimmers.filter(e=>e.moving>.1).flatMap(e=>[0,1,2,3].map(i=>({e,i})));
    syncPool(this.scene,this.splashes,drops,()=>new Mesh(new SphereGeometry(1.2,5,4),solid("#9aadaa")),(mesh,{e,i})=>{
      const phase=(t*3+i*.25)%1,angle=i*Math.PI/2+e.walk*.05;
      mesh.position.set(e.x+Math.cos(angle)*(8+phase*13),WATER.surface+1+Math.sin(phase*Math.PI)*7,e.y+Math.sin(angle)*(8+phase*13));
      mesh.scale.setScalar((1-phase)*.9+.1);
    });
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
    this.waterMaterial.dispose();
    disposeSurfaces();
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
