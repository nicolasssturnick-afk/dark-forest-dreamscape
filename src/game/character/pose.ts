/** Matemática pura do rig do personagem (sem React e sem three.js). */
export interface V3 { x: number; y: number; z: number }

/** Limites das articulações em radianos (cotovelo e joelho dobram para um lado só). */
export const JOINTS = {
  cotovelo: { min: 0, max: 2.5 },
  joelho: { min: 0, max: 2.3 },
  pescoco: 0.7, // torção máxima da cabeça em relação ao tronco
  tronco: 0.9, // torção máxima do tronco em relação ao quadril
  quadril: { min: -1.1, max: 1.1 },
};

/** Proporções (unidades do mundo). Altura total ~70, igual ao corpo anterior. */
export const BODY = {
  quadrilAltura: 26, coxa: 13.5, canela: 12.5, troncoAltura: 22, pescoco: 4, cabecaRaio: 7.5,
  ombroAltura: 20, ombroLargura: 9.5, braco: 13, antebraco: 12,
};

export const BLEND_SECONDS = 0.12;
/** Fase de passada por pixel percorrido (engine: walk += velocidade * dt * 12 / speed). */
export const STRIDE = { fasePorPx: 12 / 170 };

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export function angDiff(a: number, b: number) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

/**
 * IK de dois ossos. Escreve cotovelo e mão; retorna o ângulo de dobra (0 = esticado).
 * O cotovelo vai sempre para o lado do vetor `pole`, então nunca dobra ao contrário.
 */
export function solveTwoBone(s: V3, t: V3, pole: V3, l1: number, l2: number, elbow: V3, hand: V3, maxBend = JOINTS.cotovelo.max) {
  let dx = t.x - s.x, dy = t.y - s.y, dz = t.z - s.z;
  let len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) { dx = 1; dy = 0; dz = 0; len = 1; }
  dx /= len; dy /= len; dz /= len;
  const interiorMin = Math.PI - maxBend;
  const dMin = Math.sqrt(l1 * l1 + l2 * l2 - 2 * l1 * l2 * Math.cos(interiorMin)) + 1e-4;
  const d = clamp(len, Math.max(dMin, Math.abs(l1 - l2) + 1e-4), l1 + l2 - 1e-4);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const pd = pole.x * dx + pole.y * dy + pole.z * dz;
  let bx = pole.x - dx * pd, by = pole.y - dy * pd, bz = pole.z - dz * pd;
  let bl = Math.hypot(bx, by, bz);
  if (bl < 1e-6) { bx = -dy; by = dx; bz = 0; bl = Math.hypot(bx, by) || 1; if (bl < 1e-6) { bx = 0; by = 0; bz = 1; bl = 1; } }
  bx /= bl; by /= bl; bz /= bl;
  elbow.x = s.x + dx * a + bx * h; elbow.y = s.y + dy * a + by * h; elbow.z = s.z + dz * a + bz * h;
  hand.x = s.x + dx * d; hand.y = s.y + dy * d; hand.z = s.z + dz * d;
  const interior = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  return Math.PI - interior;
}

export type BodyState = "parado" | "andando" | "correndo" | "atacando" | "atirando" | "recarregando" | "coletando" | "esquivando" | "ferido" | "morto";
export const BODY_STATES: BodyState[] = ["parado", "andando", "correndo", "atacando", "atirando", "recarregando", "coletando", "esquivando", "ferido", "morto"];

export interface StateInput { dead: boolean; dodging: boolean; hurt: boolean; harvesting: boolean; attacking: boolean; shooting: boolean; reloading: boolean; moving: number }

/** Estado principal (corpo de cima). As pernas seguem só a locomoção. */
export function selectState(i: StateInput): BodyState {
  if (i.dead) return "morto";
  if (i.dodging) return "esquivando";
  if (i.hurt) return "ferido";
  if (i.harvesting) return "coletando";
  if (i.attacking) return "atacando";
  if (i.reloading) return "recarregando";
  if (i.shooting) return "atirando";
  if (i.moving > 0.85) return "correndo";
  if (i.moving > 0.08) return "andando";
  return "parado";
}

/** Parâmetros de postura por estado, misturados com pesos suaves. */
export interface Posture { agachar: number; inclinar: number; lado: number }
export const POSTURES: Record<BodyState, Posture> = {
  parado: { agachar: 0, inclinar: 0.02, lado: 0.15 },
  andando: { agachar: 0.5, inclinar: 0.08, lado: 0.2 },
  correndo: { agachar: 1.5, inclinar: 0.22, lado: 0.15 },
  atacando: { agachar: 3, inclinar: 0.12, lado: 0.45 },
  atirando: { agachar: 1, inclinar: 0.05, lado: 0.4 },
  recarregando: { agachar: 1, inclinar: 0.1, lado: 0.3 },
  coletando: { agachar: 3, inclinar: 0.2, lado: 0.45 },
  esquivando: { agachar: 7, inclinar: 0.6, lado: 0 },
  ferido: { agachar: 1, inclinar: -0.3, lado: 0.1 },
  morto: { agachar: 0, inclinar: 0, lado: 0 },
};

/** Mistura independente de FPS: pesos sempre somam 1 e nunca ficam indefinidos. */
export class StateBlender {
  weights: Record<BodyState, number> = Object.fromEntries(BODY_STATES.map((s) => [s, s === "parado" ? 1 : 0])) as Record<BodyState, number>;
  state: BodyState = "parado";
  readonly posture: Posture = { ...POSTURES.parado };
  update(state: BodyState, dt: number) {
    this.state = state;
    const k = 1 - Math.exp(-Math.max(0, dt) / (BLEND_SECONDS / 3));
    let sum = 0;
    for (const s of BODY_STATES) { const w = this.weights[s] + ((s === state ? 1 : 0) - this.weights[s]) * k; this.weights[s] = w; sum += w; }
    if (!(sum > 0)) { for (const s of BODY_STATES) this.weights[s] = s === state ? 1 : 0; sum = 1; }
    this.posture.agachar = 0; this.posture.inclinar = 0; this.posture.lado = 0;
    for (const s of BODY_STATES) {
      const w = (this.weights[s] /= sum), p = POSTURES[s];
      this.posture.agachar += p.agachar * w; this.posture.inclinar += p.inclinar * w; this.posture.lado += p.lado * w;
    }
    return this.posture;
  }
}

/** Ângulos da perna para a fase da passada; joelho limitado. */
export function legAngles(phase: number, amount: number, out: { coxa: number; joelho: number }) {
  const amp = 0.62 * amount;
  out.coxa = clamp(Math.sin(phase) * amp, JOINTS.quadril.min, JOINTS.quadril.max);
  out.joelho = clamp((Math.max(0, Math.cos(phase)) * 0.9 + 0.08) * amount * 1.3, JOINTS.joelho.min, JOINTS.joelho.max);
  return out;
}
