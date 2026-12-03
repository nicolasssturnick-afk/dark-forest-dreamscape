import { BackSide, BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, SphereGeometry, Vector3 } from "three";
import { BODY, JOINTS, StateBlender, angDiff, clamp, legAngles, selectState, solveTwoBone, type V3 } from "./pose";
import { gripFor, type GripDef } from "../config/weapons";
import { DODGE } from "../config/player";
import { EFFECTS } from "../config/animations";
import { createWeaponModel, terrainHeight, type WeaponModel } from "../sprites";
import type { Combat, PlayerState } from "../combat";
import type { Survival } from "../survival";

interface Arm { shoulder: Group; elbow: Group; hand: Group; side: number; last: Vector3; elbowW: V3; handW: V3 }
interface Leg { thigh: Group; knee: Group }

export interface RigColors { pele: string; roupa: string; calca: string; botas: string }
const X = new Vector3(1, 0, 0);

function bone(material: MeshStandardMaterial, length: number, r0: number, r1: number, axis: "x" | "-y") {
  const g = new Group();
  const mesh = new Mesh(new CylinderGeometry(r1, r0, length, 7), material);
  if (axis === "x") { mesh.rotation.z = -Math.PI / 2; mesh.position.x = length / 2; } else mesh.position.y = -length / 2;
  mesh.castShadow = true;
  g.add(mesh);
  return g;
}

/** Rig articulado: raiz → quadril → tronco → pescoço → cabeça; ombros → cotovelos → mãos; coxas → joelhos → pés. */
export class HumanRig {
  readonly group = new Group();
  readonly hips = new Group();
  readonly torso = new Group();
  readonly neck = new Group();
  readonly head = new Group();
  readonly aim = new Group();
  readonly weaponPivot = new Group();
  readonly gripMain = new Object3D();
  readonly gripSupport = new Object3D();
  readonly skin: MeshStandardMaterial;
  readonly cloth: MeshStandardMaterial;
  readonly arms: Arm[];
  readonly legs: Leg[];
  readonly blender = new StateBlender();
  weapon?: WeaponModel;
  weaponId = "";
  private grip: GripDef = gripFor("hand");
  private swapBlend = 1;
  private legYaw = 0; private lastX = NaN; private lastY = NaN; private moveDir = 0; private backward = false;
  private lastT = NaN; private deathT = 0; private breathe = 0; private brake = 0; private speed = 0;
  private readonly leg = { coxa: 0, joelho: 0 };
  private readonly v = { a: new Vector3(), b: new Vector3(), c: new Vector3(), d: new Vector3() };
  private readonly q = { a: new Quaternion(), b: new Quaternion() };
  private readonly s: V3 = { x: 0, y: 0, z: 0 }; private readonly t: V3 = { x: 0, y: 0, z: 0 }; private readonly pole: V3 = { x: 0, y: 0, z: 0 };

  constructor(colors: RigColors, scale = 1) {
    this.skin = new MeshStandardMaterial({ color: colors.pele, roughness: 0.95, flatShading: true });
    this.cloth = new MeshStandardMaterial({ color: colors.roupa, roughness: 1, flatShading: true });
    const pants = new MeshStandardMaterial({ color: colors.calca, roughness: 1, flatShading: true });
    const boots = new MeshStandardMaterial({ color: colors.botas, roughness: 0.9, flatShading: true });
    this.group.scale.setScalar(scale);
    this.group.add(this.hips);
    this.hips.position.y = BODY.quadrilAltura;
    const pelvis = new Mesh(new BoxGeometry(9, 7, 15), pants); pelvis.position.y = 1;
    this.hips.add(pelvis, this.torso, this.aim);
    const chest = new Mesh(new CylinderGeometry(8.5, 7, BODY.troncoAltura, 8), this.cloth);
    chest.scale.set(0.75, 1, 1.15); chest.position.y = BODY.troncoAltura / 2 + 2;
    const vest = new Mesh(new BoxGeometry(11, 12, 15), new MeshStandardMaterial({ color: "#3e4134", roughness: 1, flatShading: true }));
    vest.position.set(0.5, 15, 0);
    this.torso.add(chest, vest, this.neck);
    this.neck.position.y = BODY.troncoAltura + 2;
    const neckMesh = new Mesh(new CylinderGeometry(2.6, 3, BODY.pescoco + 1, 6), this.skin); neckMesh.position.y = BODY.pescoco / 2;
    this.neck.add(neckMesh, this.head);
    this.head.position.y = BODY.pescoco + BODY.cabecaRaio * 0.85;
    const skull = new Mesh(new SphereGeometry(BODY.cabecaRaio, 9, 7), this.skin); skull.scale.set(1.05, 1.08, 0.95);
    const cap = new Mesh(new SphereGeometry(BODY.cabecaRaio * 1.04, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2.1), new MeshStandardMaterial({ color: "#3c4031", roughness: 1, flatShading: true }));
    cap.position.y = 1;
    this.head.add(skull, cap);
    this.arms = [1, -1].map((side) => {
      const shoulder = bone(this.cloth, BODY.braco, 3.3, 2.9, "x");
      shoulder.position.set(0, BODY.troncoAltura - 0.5, side * BODY.ombroLargura);
      const elbow = bone(this.skin, BODY.antebraco, 2.7, 2.2, "x");
      elbow.position.x = BODY.braco;
      const hand = new Group(); hand.position.x = BODY.antebraco;
      const palm = new Mesh(new SphereGeometry(2.9, 6, 5), this.skin); palm.scale.set(1.2, 0.85, 1);
      hand.add(palm); elbow.add(hand); shoulder.add(elbow); this.torso.add(shoulder);
      return { shoulder, elbow, hand, side, last: new Vector3(), elbowW: { x: 0, y: 0, z: 0 }, handW: { x: 0, y: 0, z: 0 } };
    });
    this.legs = [1, -1].map((side) => {
      const thigh = bone(pants, BODY.coxa, 4.2, 3.6, "-y"); thigh.position.set(0, 0, side * 4.6);
      const knee = bone(pants, BODY.canela, 3.4, 2.9, "-y"); knee.position.y = -BODY.coxa;
      const foot = new Mesh(new BoxGeometry(9, 3.4, 5), boots); foot.position.set(2.2, -BODY.canela - 0.3, 0);
      knee.add(foot); thigh.add(knee); this.hips.add(thigh);
      return { thigh, knee };
    });
    this.aim.add(this.weaponPivot);
    this.weaponPivot.add(this.gripMain, this.gripSupport);
    const outline = new MeshBasicMaterial({ color: "#171b1c", side: BackSide });
    const meshes: Mesh[] = [];
    this.group.traverse((o: Object3D) => { if (o instanceof Mesh) meshes.push(o); });
    for (const m of meshes) { m.castShadow = true; const o = new Mesh(m.geometry, outline); o.scale.setScalar(1.05); o.name = "outline"; m.add(o); }
  }

  setWeapon(id: string, dispose: (o: Object3D) => void) {
    if (this.weaponId === id) return;
    if (this.weapon) { this.weaponPivot.remove(this.weapon.group); dispose(this.weapon.group); }
    this.weapon = createWeaponModel(id);
    this.weaponId = id;
    this.weaponPivot.add(this.weapon.group);
    this.grip = gripFor(id);
    this.gripMain.position.fromArray(this.grip.principal);
    this.gripSupport.position.fromArray(this.grip.apoio);
    if (this.arms[0] && this.arms[0].last.lengthSq() > 0) this.swapBlend = 0;
  }

  /** Atualiza a pose a partir do estado já calculado pela lógica (a lógica nunca espera a animação). */
  update(p: PlayerState, combat: Combat, survival: Survival, moving: number, t: number) {
    const dt = Number.isFinite(this.lastT) ? clamp(t - this.lastT, 0, 0.05) : 0; this.lastT = t;
    const harvesting = survival.swing > 0;
    const firearm = !harvesting && combat.weapon.tipo === "fogo";
    const dead = p.health <= 0;
    this.deathT = dead ? this.deathT + dt : 0;
    const state = selectState({ dead, dodging: combat.dodgeT > 0, hurt: combat.hurt > 0.12, harvesting, attacking: !!combat.anim, shooting: firearm && combat.recoil > 0, reloading: combat.reloadT > 0, moving });
    const posture = this.blender.update(state, dt);

    // direção: pernas seguem o movimento, tronco e cabeça seguem a mira
    if (Number.isFinite(this.lastX) && dt > 0) {
      const dx = p.x - this.lastX, dy = p.y - this.lastY, sp = Math.hypot(dx, dy) / dt;
      const prev = this.speed; this.speed += (sp - this.speed) * (1 - Math.exp(-12 * dt));
      this.brake = Math.max(0, this.brake * Math.exp(-6 * dt) + Math.max(0, prev - this.speed) * 0.004);
      if (sp > 5) this.moveDir = Math.atan2(dy, dx);
    }
    this.lastX = p.x; this.lastY = p.y;
    const locomotion = combat.dodgeT > 0 ? 0 : moving;
    let legTarget = p.angle;
    if (locomotion > 0.08) {
      this.backward = Math.abs(angDiff(this.moveDir, p.angle)) > Math.PI * 0.6;
      legTarget = this.backward ? this.moveDir + Math.PI : this.moveDir;
    } else if (Math.abs(angDiff(p.angle, this.legYaw)) < JOINTS.tronco * 0.7) legTarget = this.legYaw;
    this.legYaw += angDiff(legTarget, this.legYaw) * (1 - Math.exp(-10 * dt));
    if (dt === 0) this.legYaw = legTarget;
    let aimRel = angDiff(p.angle, this.legYaw);
    if (Math.abs(aimRel) > JOINTS.tronco + JOINTS.pescoco) { this.legYaw = p.angle - Math.sign(aimRel) * (JOINTS.tronco + JOINTS.pescoco); aimRel = angDiff(p.angle, this.legYaw); }

    const fall = Math.min(1, this.deathT / 0.7), fallE = fall * fall * (3 - 2 * fall);
    this.group.position.set(p.x, terrainHeight(p.x, p.y) + fallE * 4, p.y);
    this.group.rotation.set(0, -this.legYaw, fallE * Math.PI / 2);

    // pernas: passada sincronizada com a fase que a lógica já avança pela distância
    this.breathe += dt;
    const dodgeK = combat.dodgeT > 0 ? 1 - combat.dodgeT / DODGE.duracao : 0;
    const phase = this.backward ? -p.walk : p.walk;
    const run = clamp((locomotion - 0.6) / 0.4, 0, 1);
    const [l0, l1] = this.legs;
    for (const [i, lg] of [l0, l1].entries()) {
      if (!lg) continue;
      legAngles(phase + i * Math.PI, locomotion * (1 + run * 0.35), this.leg);
      const crouchKnee = posture.agachar * 0.06 + (dodgeK > 0 ? Math.sin(dodgeK * Math.PI) * 1.2 * (i ? 0.6 : 1) : 0) + fallE * 0.2;
      lg.thigh.rotation.z = this.leg.coxa + crouchKnee * 0.5 + (dodgeK > 0 && i === 0 ? Math.sin(dodgeK * Math.PI) * 0.6 : 0);
      lg.knee.rotation.z = -clamp(this.leg.joelho + crouchKnee, JOINTS.joelho.min, JOINTS.joelho.max);
    }
    const bob = Math.abs(Math.cos(p.walk)) * locomotion * (1.2 + run);
    const idle = Math.sin(this.breathe * 1.7) * 0.35 * (1 - locomotion);
    this.hips.position.y = BODY.quadrilAltura - posture.agachar + bob + idle * 0.4;
    this.hips.position.z = Math.sin(this.breathe * 0.8) * 0.6 * (1 - locomotion);
    this.hips.rotation.set(Math.sin(p.walk) * 0.06 * locomotion, 0, 0);

    // tronco: torção limitada, postura de lado ao mirar/atacar, inclinação ao correr e peso ao frear
    const side = posture.lado + (this.grip.pose === "pistola" ? 0 : 0.1);
    const torsoFacing = clamp(aimRel, -JOINTS.tronco, JOINTS.tronco) - side;
    const lean = posture.inclinar + run * 0.12 - Math.min(0.25, this.brake) + (dodgeK > 0 ? Math.sin(dodgeK * Math.PI) * 0.5 : 0) - (combat.hurt > 0 ? combat.hurt * 0.6 : 0);
    this.torso.rotation.set(-Math.sin(p.walk) * 0.04 * locomotion, -torsoFacing, -lean);
    this.torso.scale.y = 1 + Math.sin(this.breathe * 1.7) * 0.012;
    this.head.rotation.set(0, -clamp(aimRel - torsoFacing, -JOINTS.pescoco, JOINTS.pescoco), lean * 0.4 + (combat.hurt > 0 ? combat.hurt * 0.8 : 0));

    // arma: referencial da mira; animações seguem os tempos da lógica
    const g = this.grip; let [px, py, pz] = g.posicao; let [rx, ry, rz] = g.rotacao; let yaw = 0;
    const a = combat.anim;
    if (harvesting) {
      const k = 1 - survival.swing / EFFECTS.golpe; // golpe termina quando o recurso é aplicado
      const wind = k < 0.35 ? k / 0.35 : 1 - (k - 0.35) / 0.65;
      rz = g.rotacao[2] + wind * 1.4 - (k > 0.35 ? (k - 0.35) / 0.65 * 0.8 : 0);
      py += wind * 12 - 2 * k; px -= wind * 3; yaw = 0.2 - 0.3 * k;
    } else if (a) {
      const half = (a.w.arco ?? 90) * Math.PI / 360, heavy = g.pose === "pesada";
      let o: number, raise: number;
      if (a.t < a.prep) { const k = a.t / Math.max(0.001, a.prep); o = (half + 0.3) * ease(k); raise = k; }
      else if (a.t < a.prep + 0.2) { const k = (a.t - a.prep) / 0.2; o = half + 0.3 - (2 * half + 0.3) * ease(k); raise = 1 - k; }
      else { const k = (a.t - a.prep - 0.2) / 0.15; o = -half * (1 - k); raise = 0; }
      yaw = o + angDiff(a.angle, p.angle);
      rz += raise * (heavy ? 0.7 : 0.35) - 0.3; px += 6; py += raise * (heavy ? 8 : 4);
    } else if (firearm) {
      const r = combat.recoil / 0.12;
      px -= r * 4.5; rz += r * 0.3; py += r * 1.5;
      if (combat.reloadT > 0) { const k = Math.sin((1 - combat.reloadT / combat.reloadDur) * Math.PI); rx += k * 0.8; rz -= k * 0.35; py -= k * 4; px -= k * 4; }
    } else if (locomotion > 0.08) py += Math.sin(p.walk * 2) * 0.6 * locomotion;
    py += idle;
    const r = Math.hypot(px, pz) || 1, base = Math.atan2(pz, px);
    this.aim.rotation.set(0, -(aimRel), 0);
    this.weaponPivot.position.set(Math.cos(base + yaw) * r, py, Math.sin(base + yaw) * r);
    this.weaponPivot.rotation.set(rx, -(ry + yaw), rz);
    if (this.weapon) {
      this.weapon.group.position.x = 0;
      this.weapon.flash.visible = combat.muzzle > 0 && firearm;
      if (this.weapon.flash.visible) { this.weapon.flash.scale.setScalar(Math.max(0.2, combat.muzzle / 0.07)); this.weapon.flash.rotation.x = combat.time * 31; }
    }

    // mãos presas na arma por IK de dois ossos
    this.group.updateMatrixWorld(true);
    this.swapBlend = Math.min(1, this.swapBlend + dt / 0.15);
    const reloadW = firearm && combat.reloadT > 0 ? Math.sin(clamp((1 - combat.reloadT / combat.reloadDur - 0.1) / 0.6, 0, 1) * Math.PI) : 0;
    for (const arm of this.arms) {
      const target = (arm.side > 0 ? this.gripMain : this.gripSupport).getWorldPosition(this.v.a);
      if (arm.side < 0 && reloadW > 0) { this.v.b.set(3, -1, -8); this.hips.localToWorld(this.v.b); target.lerp(this.v.b, reloadW); }
      if (this.swapBlend < 1 && arm.last.lengthSq() > 0) target.lerp(arm.last, 1 - this.swapBlend).copy(target);
      const sw = arm.shoulder.getWorldPosition(this.v.c);
      this.torso.getWorldQuaternion(this.q.a);
      this.v.d.set(-0.4, -1, arm.side * 0.9).applyQuaternion(this.q.a);
      this.s.x = sw.x; this.s.y = sw.y; this.s.z = sw.z; this.t.x = target.x; this.t.y = target.y; this.t.z = target.z;
      this.pole.x = this.v.d.x; this.pole.y = this.v.d.y; this.pole.z = this.v.d.z;
      const sc = this.group.scale.x;
      solveTwoBone(this.s, this.t, this.pole, BODY.braco * sc, BODY.antebraco * sc, arm.elbowW, arm.handW);
      this.v.b.set(arm.elbowW.x - sw.x, arm.elbowW.y - sw.y, arm.elbowW.z - sw.z).normalize();
      this.q.b.setFromUnitVectors(X, this.v.b);
      arm.shoulder.quaternion.copy(this.q.a.invert().multiply(this.q.b));
      this.v.b.set(arm.handW.x - arm.elbowW.x, arm.handW.y - arm.elbowW.y, arm.handW.z - arm.elbowW.z).normalize();
      this.q.a.setFromUnitVectors(X, this.v.b);
      // referencial do ombro em mundo = q.b
      arm.elbow.quaternion.copy(this.q.b.invert().multiply(this.q.a));
      arm.last.set(arm.handW.x, arm.handW.y, arm.handW.z);
    }
  }
}

function ease(k: number) { return 1 - (1 - k) * (1 - k); }
