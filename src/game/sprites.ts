import {
  BackSide,
  CanvasTexture,
  TextureLoader,
  RepeatWrapping,
  SRGBColorSpace,
  MeshBasicMaterial,
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
} from "three";
import { fbm, hash2 } from "./noise";
import { quarryBlend, biomeAt } from "./map";
import { WORLD } from "./config/world";
import { MANIFEST } from "./config/manifest";
import texDirt from "../assets/textures/ground_dirt.png.asset.json";
import texForest from "../assets/textures/ground_forest.png.asset.json";
import texLeaves from "../assets/textures/ground_leaves.png.asset.json";
import texRocky from "../assets/textures/ground_stone.png.asset.json";
import texMud from "../assets/textures/ground_mud.png.asset.json";
import texBark from "../assets/textures/bark.png.asset.json";
import texFoliage from "../assets/textures/foliage.png.asset.json";
import texRock from "../assets/textures/rock_face.png.asset.json";

const sharedMaterials = new Map<string, MeshStandardMaterial>();

/** Materiais sólidos compartilhados pelos objetos estáticos. */
export function solid(color: string, emissive = "#000000", emissiveIntensity = 0) {
  const key = `${color}:${emissive}:${emissiveIntensity}`;
  let material = sharedMaterials.get(key);
  if (!material) {
    material = new MeshStandardMaterial({ color, roughness: 0.88, metalness: 0.04, flatShading: true });
    material.emissive = new Color(emissive);
    material.emissiveIntensity = emissiveIntensity;
    sharedMaterials.set(key, material);
  }
  return material;
}

export const SURFACE = {
  dirt: "#827566", grass: "#737b5e", stone: "#889098", bark: "#81705e",
  forest: "#737b5e", leaves: "#7e6650", rocky: "#80868a", mud: "#6e665c",
};
/** Painted textures cut from the user's reference atlas (colour maps); bump stays procedural. */
const PAINTED: Record<Surface, string> = {
  dirt: texDirt.url, grass: texFoliage.url, stone: texRock.url, bark: texBark.url,
  forest: texForest.url, leaves: texLeaves.url, rocky: texRocky.url, mud: texMud.url,
};
let loader: TextureLoader | null = null;
type Surface = keyof typeof SURFACE;
const textureCache = new Map<Surface, { map: CanvasTexture; bump: CanvasTexture }>();
/** CPU-generated, seamless maps: cached for the lifetime of the renderer. */
export function surfaceTextures(kind: Surface) {
  const cached = textureCache.get(kind);
  if (cached) return cached;
  const canvas = document.createElement("canvas"), bumpCanvas = document.createElement("canvas");
  canvas.width = canvas.height = bumpCanvas.width = bumpCanvas.height = 256;
  const ctx = canvas.getContext("2d"), bumpCtx = bumpCanvas.getContext("2d");
  if (!ctx || !bumpCtx) throw new Error("Canvas procedural indisponível");
  const image = ctx.createImageData(256, 256), heights = bumpCtx.createImageData(256, 256);
  const base = new Color(SURFACE[kind]);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const grain = hash2(71, x, y), broad = fbm(53, x / 24, y / 24);
    const cracks = Math.abs(Math.sin(x * .087 + Math.sin(y * .035) * 2.8) * Math.sin(y * .093 + Math.sin(x * .041) * 2));
    const grooves = Math.pow(Math.abs(Math.sin(x * .27 + Math.sin(y * .032) * 2)), 9);
    const relief = kind === "bark" ? .35 + broad * .3 + grooves * .3 : kind === "stone" ? (cracks < .045 ? .18 : .45 + broad * .35) : .35 + broad * .35 + grain * .3;
    const light = .55 + relief * .65 + (kind === "dirt" && grain > .965 ? .25 : 0);
    const i = (y * 256 + x) * 4;
    // Color components above are linear; encode the painted map to sRGB.
    const color = base.clone().multiplyScalar(light).convertLinearToSRGB();
    image.data[i] = color.r * 255; image.data[i + 1] = color.g * 255; image.data[i + 2] = color.b * 255; image.data[i + 3] = 255;
    heights.data[i] = heights.data[i + 1] = heights.data[i + 2] = relief * 255; heights.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0); bumpCtx.putImageData(heights, 0, 0);
  loader ??= new TextureLoader();
  const map = loader.load(PAINTED[kind]), bump = new CanvasTexture(bumpCanvas);
  map.colorSpace = SRGBColorSpace;
  for (const texture of [map, bump]) { texture.wrapS = texture.wrapT = RepeatWrapping; texture.anisotropy = 2; }
  const result = { map, bump }; textureCache.set(kind, result); return result;
}
const texturedMaterials = new Map<string, MeshStandardMaterial>();
export function textured(kind: Surface, color = "#ffffff") {
  const key = `${kind}:${color}`;
  let material = texturedMaterials.get(key);
  if (!material) {
    const textures = surfaceTextures(kind);
    const tint = new Color(color).lerp(new Color("#ffffff"), .72);
    material = new MeshStandardMaterial({ color: tint, map: textures.map, bumpMap: textures.bump, bumpScale: kind === "bark" ? .65 : .35, roughness: .96, metalness: 0 });
    texturedMaterials.set(key, material);
  }
  return material;
}
export function pathBlend(x: number, y: number) {
  const noise = fbm(WORLD.seed + 211, x / 320, y / 320);
  return 1 - Math.min(1, Math.abs(noise - .5) / .055);
}
export function terrainHeight(x: number, y: number) {
  if (biomeAt(x, y) === "agua") return -10;
  return (1 - pathBlend(x, y)) * (2 + fbm(WORLD.seed + 83, x / 170, y / 170) * 9 + quarryBlend(x, y) * 10);
}
export function disposeSurfaces() {
  for (const pair of textureCache.values()) { pair.map.dispose(); pair.bump.dispose(); }
  for (const material of texturedMaterials.values()) material.dispose();
  textureCache.clear(); texturedMaterials.clear(); sharedMaterials.clear();
}

export interface WeaponModel {
  group: Group;
  muzzle: Object3D;
  flash: Mesh;
}

/** Arma ou ferramenta geométrica, alinhada no eixo local +x. */
export function createWeaponModel(id: string): WeaponModel {
  const group = new Group();
  const metal = solid("#a8ada9");
  const darkMetal = solid("#272b2c");
  const wood = solid("#67472c");
  if (id === "pistola_9mm") {
    const body = new Mesh(new BoxGeometry(22, 7, 6), darkMetal);
    body.position.set(9, 0, 0);
    const barrel = new Mesh(new BoxGeometry(13, 3, 3), metal);
    barrel.position.set(22, 1, 0);
    const grip = new Mesh(new BoxGeometry(6, 13, 5), darkMetal);
    grip.position.set(5, -8, 0);
    grip.rotation.z = -0.18;
    group.add(body, barrel, grip);
  } else if (id === "machado_lenhador" || id.includes("machado")) {
    const handle = new Mesh(new CylinderGeometry(2, 2.4, 43, 7), wood);
    handle.rotation.z = -Math.PI / 2;
    handle.position.x = 20;
    const head = new Mesh(new BoxGeometry(9, 15, 4), id === "machado_lenhador" ? metal : solid("#777872"));
    head.position.set(39, 4, 0);
    head.rotation.z = 0.18;
    group.add(handle, head);
  } else if (id.includes("picareta")) {
    const handle = new Mesh(new CylinderGeometry(2, 2.4, 42, 7), wood);
    handle.rotation.z = -Math.PI / 2;
    handle.position.x = 20;
    const head = new Mesh(new CylinderGeometry(2, 3, 28, 6), metal);
    head.rotation.x = Math.PI / 2;
    head.position.set(39, 0, 0);
    group.add(handle, head);
  } else if (id !== "hand") {
    const blade = new Mesh(new BoxGeometry(37, 3, 5), metal);
    blade.position.set(25, 0, 0);
    const tip = new Mesh(new ConeGeometry(3.5, 10, 4), metal);
    tip.rotation.z = -Math.PI / 2;
    tip.position.set(48, 0, 0);
    const guard = new Mesh(new BoxGeometry(3, 4, 15), solid("#57452e"));
    guard.position.set(6, 0, 0);
    const grip = new Mesh(new CylinderGeometry(2.2, 2.2, 11, 7), wood);
    grip.rotation.z = -Math.PI / 2;
    grip.position.x = 0;
    group.add(blade, tip, guard, grip);
  }
  const muzzle = new Object3D();
  muzzle.position.set(id === "pistola_9mm" ? 31 : 48, 0, 0);
  const flash = new Mesh(
    new ConeGeometry(7, 25, 7),
    solid("#ffd06a", "#ff9a28", 2.2),
  );
  flash.rotation.z = -Math.PI / 2;
  flash.position.x = 12;
  flash.visible = false;
  muzzle.add(flash);
  group.add(muzzle);
  group.traverse((object: Object3D) => {
    if (object instanceof Mesh) object.castShadow = true;
  });
  return { group, muzzle, flash };
}

export interface CharacterRig {
  group: Group;
  body: Mesh;
  head: Mesh;
  leftArm: Group;
  rightArm: Group;
  leftLeg: Group;
  rightLeg: Group;
  weaponSocket: Group;
  skinMaterial: MeshStandardMaterial;
  clothMaterial: MeshStandardMaterial;
  weapon?: WeaponModel;
  weaponId: string;
}

function limb(material: MeshStandardMaterial, length: number, radius: number) {
  const pivot = new Group();
  const mesh = new Mesh(new CylinderGeometry(radius * 0.82, radius, length, 7), material);
  mesh.rotation.z = -Math.PI / 2;
  mesh.position.x = length / 2;
  mesh.castShadow = true;
  pivot.add(mesh);
  return pivot;
}

function leg(material: MeshStandardMaterial) {
  const pivot = new Group();
  const mesh = new Mesh(new CylinderGeometry(3.3, 4, 24, 7), material);
  mesh.position.y = -12;
  mesh.castShadow = true;
  pivot.add(mesh);
  return pivot;
}

/** Corpo sólido com pivôs reutilizados pelas animações já existentes. */
export function createCharacterRig(skin: string, cloth: string): CharacterRig {
  const group = new Group();
  const skinMaterial = new MeshStandardMaterial({ color: skin, roughness: 0.95, flatShading: true });
  const clothMaterial = new MeshStandardMaterial({ color: cloth, roughness: 1, flatShading: true });
  const pantsMaterial = new MeshStandardMaterial({ color: "#242521", roughness: 1, flatShading: true });
  const body = new Mesh(new CylinderGeometry(8, 11, 29, 8), clothMaterial);
  body.position.y = 39;
  const head = new Mesh(new SphereGeometry(8.5, 9, 7), skinMaterial);
  head.position.set(2, 61, 0);
  const leftLeg = leg(pantsMaterial);
  const rightLeg = leg(pantsMaterial);
  leftLeg.position.set(0, 25, -5);
  rightLeg.position.set(0, 25, 5);
  const leftArm = limb(skinMaterial, 24, 3.4);
  const rightArm = limb(skinMaterial, 24, 3.4);
  leftArm.position.set(0, 50, -11);
  rightArm.position.set(0, 50, 11);
  const weaponSocket = new Group();
  weaponSocket.position.x = 24;
  rightArm.add(weaponSocket);
  group.add(body, head, leftLeg, rightLeg, leftArm, rightArm);
  const outlineMaterial = new MeshBasicMaterial({ color: "#171b1c", side: BackSide });
  group.traverse((object: Object3D) => {
    if (!(object instanceof Mesh) || object.name === "outline") return;
    const outline = new Mesh(object.geometry, outlineMaterial);
    outline.scale.setScalar(1.045);
    outline.name = "outline";
    object.add(outline);
  });
  body.castShadow = true;
  head.castShadow = true;
  return { group, body, head, leftArm, rightArm, leftLeg, rightLeg, weaponSocket, skinMaterial, clothMaterial, weaponId: "" };
}

export interface ChestRig { group: Group; lid: Group }

export function createChestRig(): ChestRig {
  const group = new Group();
  const wood = textured("bark", "#8b7761");
  const bands = solid("#302d29");
  const base = new Mesh(new BoxGeometry(36, 18, 25), wood);
  base.position.y = 9;
  const lock = new Mesh(new BoxGeometry(5, 8, 3), bands);
  lock.position.set(0, 13, 14);
  const lid = new Group();
  lid.position.set(0, 18, -12);
  const lidMesh = new Mesh(new BoxGeometry(38, 9, 26), wood);
  lidMesh.position.set(0, 4.5, 12);
  const band = new Mesh(new BoxGeometry(6, 10, 27), bands);
  band.position.set(0, 4.5, 12);
  lid.add(lidMesh, band);
  group.add(base, lock, lid);
  group.traverse((object: Object3D) => {
    if (object instanceof Mesh) { object.castShadow = true; object.receiveShadow = true; }
  });
  return { group, lid };
}

// Os ícones 2D continuam disponíveis somente para o HUD e o mapa em React/Canvas.
const images = new Map<string, HTMLImageElement>();
export function spriteImage(id: string) {
  const def = MANIFEST[id]; if (!def) return null;
  let image = images.get(id);
  if (!image) { image = new Image(); image.src = def.url; images.set(id, image); }
  return image.complete && image.naturalWidth > 0 ? image : null;
}
export function drawSprite(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, scale = 1) {
  const def = MANIFEST[id], image = spriteImage(id);
  if (!def || !image) return;
  const [w, h] = def.tamanho;
  ctx.drawImage(image, x - w * scale * def.ancora[0], y - h * scale * def.ancora[1], w * scale, h * scale);
}
export function missingImages() { return Object.values(MANIFEST).filter(d => !spriteImage(d.id)).map(d => d.arquivo); }
