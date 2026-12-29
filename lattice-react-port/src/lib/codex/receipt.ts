import { computeMetrics, generateField, rotationAt, serializePrimitives, FPS } from "./geometry";
import {
  PROTOCOL_VERSION,
  type FieldParams,
  type ImageAnalysis,
  type Receipt,
  type RoomId,
} from "./types";

export function hasCrypto() {
  return typeof crypto !== "undefined" && !!crypto.subtle;
}

export async function sha256Hex(data: string | ArrayBuffer): Promise<string> {
  if (!hasCrypto())
    throw new Error("Web Crypto (crypto.subtle) unavailable — requires a secure context");
  const buf = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Canonical JSON: recursively sorted keys, no whitespace. Undefined object properties
 * are omitted (JSON object semantics); undefined array entries and non-finite numbers
 * are rejected because they have no unambiguous canonical JSON representation.
 */
export function canonical(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("Canonical JSON does not allow NaN or Infinity");
    return JSON.stringify(value);
  }
  if (typeof value === "undefined") throw new TypeError("Canonical JSON does not allow undefined values here");
  if (typeof value !== "object") throw new TypeError(`Canonical JSON does not support ${typeof value} values`);
  if (Array.isArray(value)) {
    const items: string[] = [];
    for (let i = 0; i < value.length; i++) {
      if (!(i in value) || value[i] === undefined) {
        throw new TypeError("Canonical JSON does not allow undefined or sparse array entries");
      }
      items.push(canonical(value[i]));
    }
    return `[${items.join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(obj[k])}`)
    .join(",")}}`;
}

export async function captureReceipt(input: {
  room: RoomId;
  params: FieldParams;
  frame: number;
  image: ImageAnalysis | null;
}): Promise<Receipt> {
  const prims = generateField(input.params, input.frame, input.room);
  const metrics = computeMetrics(prims, input.params, input.frame);
  const image = input.image ? (({ symmetryScores: _s, ...rest }) => rest)(input.image) : null;
  const base: Receipt = {
    id: `R-${Date.now().toString(36).toUpperCase()}`,
    protocolVersion: PROTOCOL_VERSION,
    capturedAt: new Date().toISOString(),
    status: "FAILED",
    verification: "UNVERIFIED",
    state: {
      room: input.room,
      params: { ...input.params },
      frame: input.frame,
      timeSeconds: Number((input.frame / FPS).toFixed(4)),
      metrics,
      geometryDigest: null,
      image,
    },
    digest: null,
  };
  try {
    base.state.geometryDigest = await sha256Hex(serializePrimitives(prims));
    base.digest = await sha256Hex(
      canonical({ protocolVersion: base.protocolVersion, ...base.state }),
    );
    base.status = "HASHED";
  } catch (e) {
    base.error = e instanceof Error ? e.message : String(e);
  }
  return base;
}

/** Re-derive geometry and every deterministic derived field before checking the receipt digest. */
export async function verifyReceipt(r: Receipt): Promise<{ ok: boolean; detail: string }> {
  if (r.status !== "HASHED" || !r.digest) return { ok: false, detail: "Receipt was never hashed" };
  if (r.protocolVersion !== PROTOCOL_VERSION)
    return { ok: false, detail: `Unsupported protocol version: ${r.protocolVersion}` };
  try {
    const expectedTimeSeconds = Number((r.state.frame / FPS).toFixed(4));
    if (r.state.timeSeconds !== expectedTimeSeconds)
      return { ok: false, detail: "Derived timeSeconds mismatch" };

    const prims = generateField(r.state.params, r.state.frame, r.state.room);
    const expectedMetrics = computeMetrics(prims, r.state.params, r.state.frame);
    if (canonical(r.state.metrics) !== canonical(expectedMetrics))
      return { ok: false, detail: "Derived metrics mismatch" };

    const g = await sha256Hex(serializePrimitives(prims));
    if (g !== r.state.geometryDigest)
      return { ok: false, detail: "Geometry digest mismatch on regeneration" };
    const d = await sha256Hex(canonical({ protocolVersion: r.protocolVersion, ...r.state }));
    if (d !== r.digest) return { ok: false, detail: "State digest mismatch" };
    return { ok: true, detail: "Geometry, derived fields, protocol version, and both digests match" };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
}

export function receiptToText(r: Receipt): string {
  const p = r.state.params;
  const m = r.state.metrics;
  const img = r.state.image;
  return [
    "ASIN • DMT WORLD / SPATIAL CODEX — STATE RECEIPT",
    "=".repeat(52),
    `Receipt ID        ${r.id}`,
    `Protocol          ${r.protocolVersion}`,
    `Captured (UTC)    ${r.capturedAt}`,
    `Hash status       ${r.status}${r.error ? ` — ${r.error}` : ""}`,
    `Verification      ${r.verification}`,
    "",
    "STATE",
    `  Room            ${r.state.room}`,
    `  Geometry        ${p.geometry}`,
    `  Depth           ${p.depth}`,
    `  Density         ${p.density}`,
    `  Symmetry        ${p.symmetry}-fold`,
    `  Complexity      ${p.complexity}`,
    `  Seed            ${p.seed}`,
    `  Frame           ${r.state.frame}  (t = ${r.state.timeSeconds}s @ ${FPS} fps)`,
    `  Rotation        ${((rotationAt(r.state.frame) * 180) / Math.PI).toFixed(3)}°`,
    "",
    "METRICS (computed from model geometry)",
    `  Primitives      ${m.primitives}`,
    `  Vertices        ${m.vertices}`,
    `  Path length     ${m.pathLength}`,
    `  Mean radius     ${m.meanRadius}`,
    `  Radial spread   ${m.radialSpread}`,
    `  Struct. entropy ${m.structuralEntropy} bits`,
    "",
    "FORMATION IMAGE",
    img
      ? [
          `  File            ${img.fileName} (${img.fileSize} bytes, ${img.mime})`,
          `  Status          ${img.status}${img.error ? ` — ${img.error}` : ""}`,
          `  File SHA-256    ${img.sha256 ?? "—"}`,
          `  Centroid offset x=${img.centroid.x} y=${img.centroid.y}`,
          `  Best sym. order ${img.bestOrder}`,
        ].join("\n")
      : "  none attached",
    "",
    "DIGESTS (SHA-256)",
    `  Geometry        ${r.state.geometryDigest ?? "UNAVAILABLE"}`,
    `  State           ${r.digest ?? "UNAVAILABLE"}`,
    "",
    "BOUNDARY",
    "  This visualization is a mathematical model. It is not evidence that",
    "  DMT entities or spaces exist externally. Phenomenological mappings are",
    "  SYMBOLIC; only hashing and regeneration are IMPLEMENTED/TESTED.",
  ].join("\n");
}

export function download(name: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}