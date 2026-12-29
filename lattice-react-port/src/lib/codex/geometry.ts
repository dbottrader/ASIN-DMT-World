import type { FieldMetrics, FieldParams, Primitive, RoomId } from "./types";

/** Deterministic PRNG (mulberry32). Same seed → same sequence. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
export const FPS = 60;

export function rotationAt(frame: number) {
  return (frame / FPS) * 0.2;
}

/**
 * Pure geometry generator. Coordinates are normalized to [-1, 1] around the
 * field center; the renderer scales them. Output depends only on
 * (params, frame, room), which makes captured states reproducible.
 */
export function generateField(p: FieldParams, frame: number, room: RoomId): Primitive[] {
  const t = frame / FPS;
  const spin = rotationAt(frame);
  const rnd = mulberry32(p.seed);
  const phases = Array.from({ length: 16 }, () => rnd() * TAU);
  const out: Primitive[] = [];

  switch (p.geometry) {
    case "chrysanthemum": {
      for (let l = 1; l <= p.depth; l++) {
        const base = (l / p.depth) * 0.92;
        const dir = l % 2 ? 1 : -1;
        const pts: number[] = [];
        for (let i = 0; i <= p.density; i++) {
          const th = (i / p.density) * TAU;
          const petal = Math.abs(Math.sin((p.symmetry * th) / 2 + spin * dir + phases[l % 16]!));
          let r = base * (0.55 + 0.45 * Math.pow(petal, 1 / p.complexity));
          for (let h = 2; h <= p.complexity; h++) {
            r +=
              (0.06 / h) *
              base *
              Math.sin(h * p.symmetry * th + t * h * 0.5 + phases[(l + h) % 16]!);
          }
          pts.push(r * Math.cos(th + spin * 0.3), r * Math.sin(th + spin * 0.3));
        }
        out.push({ k: "path", pts, closed: true, layer: l });
      }
      break;
    }
    case "metatron": {
      const levels = Math.min(p.depth, 6);
      for (let lv = 0; lv < levels; lv++) {
        const s = Math.pow(0.62, lv);
        const d = 0.3 * s;
        const rot = spin * (lv % 2 ? -1 : 1) + phases[lv]!;
        const centers: [number, number][] = [[0, 0]];
        for (let ring = 1; ring <= 2; ring++)
          for (let k = 0; k < 6; k++) {
            const a = rot + (k * TAU) / 6;
            centers.push([ring * d * Math.cos(a), ring * d * Math.sin(a)]);
          }
        centers.forEach(([x, y]) => out.push({ k: "circle", x, y, r: d / 2, layer: lv + 1 }));
        for (let i = 0; i < centers.length; i++)
          for (let j = i + 1; j < centers.length; j++)
            out.push({
              k: "path",
              pts: [...centers[i]!, ...centers[j]!],
              closed: false,
              layer: lv + 1,
            });
      }
      // Symmetry star {n/complexity}
      const n = p.symmetry;
      const step = Math.max(1, Math.min(p.complexity, Math.floor((n - 1) / 2)));
      const pts: number[] = [];
      for (let i = 0; i <= n; i++) {
        const a = -spin + ((i * step) % n) * (TAU / n);
        pts.push(0.9 * Math.cos(a), 0.9 * Math.sin(a));
      }
      out.push({ k: "path", pts, closed: true, layer: 0 });
      break;
    }
    case "flower": {
      const rings = p.depth;
      const r = (0.85 / (2 * rings + 1)) * 1.15;
      for (let q = -rings; q <= rings; q++)
        for (let s = -rings; s <= rings; s++) {
          if (Math.abs(q + s) > rings) continue;
          const x0 = r * (q + s / 2);
          const y0 = (r * (s * Math.sqrt(3))) / 2;
          const x = x0 * Math.cos(spin) - y0 * Math.sin(spin);
          const y = x0 * Math.sin(spin) + y0 * Math.cos(spin);
          const ring = Math.max(Math.abs(q), Math.abs(s), Math.abs(q + s));
          out.push({ k: "circle", x, y, r, layer: ring });
        }
      out.push({ k: "circle", x: 0, y: 0, r: Math.min(0.97, r * (rings + 1)), layer: 0 });
      // Rosette: symmetry-fold petals with complexity harmonics
      const pts: number[] = [];
      for (let i = 0; i <= p.density; i++) {
        const th = (i / p.density) * TAU;
        const rr = 0.95 + 0.03 * Math.cos(p.symmetry * th - spin * 2) * Math.cos(p.complexity * th);
        pts.push(rr * Math.cos(th), rr * Math.sin(th));
      }
      out.push({ k: "path", pts, closed: true, layer: 0 });
      break;
    }
    case "spiral": {
      const n = Math.round((p.density * p.depth) / 2);
      const ga = GOLDEN * (1 + (p.complexity - 1) * 0.0015);
      for (let i = 1; i <= n; i++) {
        const rr = 0.92 * Math.sqrt(i / n);
        const a = i * ga + spin;
        out.push({
          k: "circle",
          x: rr * Math.cos(a),
          y: rr * Math.sin(a),
          r: 0.004 + 0.012 * rr,
          layer: (i % 3) + 1,
        });
      }
      for (let arm = 0; arm < p.symmetry; arm++) {
        const pts: number[] = [];
        const off = (arm * TAU) / p.symmetry - spin * 0.5 + phases[arm % 16]! * 0.02;
        for (let i = 0; i <= 80; i++) {
          const u = i / 80;
          const rr = 0.04 * Math.exp(u * Math.log(0.95 / 0.04));
          const a = off + u * TAU * (0.6 + p.complexity * 0.12);
          pts.push(rr * Math.cos(a), rr * Math.sin(a));
        }
        out.push({ k: "path", pts, closed: false, layer: 0 });
      }
      break;
    }
  }

  if (room === "lattice") {
    const step = 2 / (p.depth * 2 + 2);
    for (let dir = 0; dir < 3; dir++) {
      const a = (dir * TAU) / 6 + spin * 0.1;
      const ca = Math.cos(a),
        sa = Math.sin(a);
      for (let k = -p.depth - 1; k <= p.depth + 1; k++) {
        const o = k * step * (Math.sqrt(3) / 2) * 2;
        out.push({
          k: "path",
          pts: [-sa * o - ca, ca * o - sa, -sa * o + ca, ca * o + sa],
          closed: false,
          layer: -1,
        });
      }
    }
  }
  return out;
}

export function computeMetrics(prims: Primitive[], p: FieldParams, frame: number): FieldMetrics {
  let vertices = 0,
    length = 0,
    rSum = 0,
    rSq = 0,
    rCount = 0;
  for (const pr of prims) {
    if (pr.k === "circle") {
      vertices += 1;
      length += TAU * pr.r;
      const d = Math.hypot(pr.x, pr.y);
      rSum += d;
      rSq += d * d;
      rCount++;
    } else {
      const n = pr.pts.length / 2;
      vertices += n;
      for (let i = 0; i < n; i++) {
        const x = pr.pts[i * 2]!,
          y = pr.pts[i * 2 + 1]!;
        const d = Math.hypot(x, y);
        rSum += d;
        rSq += d * d;
        rCount++;
        if (i > 0) length += Math.hypot(x - pr.pts[i * 2 - 2]!, y - pr.pts[i * 2 - 1]!);
      }
    }
  }
  const mean = rCount ? rSum / rCount : 0;
  const spread = rCount ? Math.sqrt(Math.max(0, rSq / rCount - mean * mean)) : 0;
  const rot = ((rotationAt(frame) * 180) / Math.PI) % 360;
  return {
    primitives: prims.length,
    vertices,
    pathLength: round(length, 4),
    meanRadius: round(mean, 4),
    radialSpread: round(spread, 4),
    rotationDeg: round(rot, 3),
    symmetryOrder: p.symmetry,
    structuralEntropy: round(Math.log2(p.symmetry * p.complexity * p.depth * (p.density / 12)), 4),
  };
}

export function round(v: number, d = 3) {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

/** Quantized serialization of primitives used for the geometry digest. */
export function serializePrimitives(prims: Primitive[]) {
  return prims
    .map((p) =>
      p.k === "circle"
        ? `c${p.layer}:${p.x.toFixed(4)},${p.y.toFixed(4)},${p.r.toFixed(4)}`
        : `p${p.layer}${p.closed ? "z" : ""}:${p.pts.map((v) => v.toFixed(4)).join(",")}`,
    )
    .join("|");
}