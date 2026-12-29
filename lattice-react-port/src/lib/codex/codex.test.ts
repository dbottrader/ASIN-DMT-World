import { describe, expect, it } from "vitest";
import { computeMetrics, generateField, mulberry32, serializePrimitives } from "./geometry";
import { canonical, captureReceipt, sha256Hex, verifyReceipt } from "./receipt";
import { DEFAULT_PARAMS, GEOMETRIES, type FieldParams } from "./types";

const ser = (p: FieldParams, f: number, room: "world" | "lattice" = "world") =>
  serializePrimitives(generateField(p, f, room));

describe("mulberry32", () => {
  it("is deterministic per seed and differs across seeds", () => {
    const a = mulberry32(42),
      b = mulberry32(42),
      c = mulberry32(43);
    const sa = [a(), a(), a()],
      sb = [b(), b(), b()],
      sc = [c(), c(), c()];
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
    sa.forEach((v) => {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    });
  });
});

describe.each(GEOMETRIES.map((g) => g.id))("geometry %s", (geometry) => {
  const p: FieldParams = { ...DEFAULT_PARAMS, geometry };

  it("same params + frame → identical geometry", () => {
    expect(ser(p, 120)).toBe(ser({ ...p }, 120));
  });

  it("produces finite, non-empty primitives within the field", () => {
    const prims = generateField(p, 37, "world");
    expect(prims.length).toBeGreaterThan(0);
    for (const pr of prims) {
      const nums = pr.k === "circle" ? [pr.x, pr.y, pr.r] : pr.pts;
      nums.forEach((n) => expect(Number.isFinite(n)).toBe(true));
      if (pr.k === "path") nums.forEach((n) => expect(Math.abs(n)).toBeLessThanOrEqual(1.5));
    }
  });

  it("frame change alters geometry (rotation advances)", () => {
    expect(ser(p, 0)).not.toBe(ser(p, 60));
  });

  it("depth and symmetry changes alter geometry", () => {
    expect(ser(p, 10)).not.toBe(ser({ ...p, depth: p.depth - 1 }, 10));
    expect(ser(p, 10)).not.toBe(ser({ ...p, symmetry: p.symmetry + 1 }, 10));
  });

  it("lattice room adds overlay primitives", () => {
    expect(generateField(p, 5, "lattice").length).toBeGreaterThan(
      generateField(p, 5, "world").length,
    );
  });

  it("metrics are deterministic", () => {
    const m1 = computeMetrics(generateField(p, 9, "world"), p, 9);
    const m2 = computeMetrics(generateField(p, 9, "world"), p, 9);
    expect(m1).toEqual(m2);
    expect(m1.primitives).toBeGreaterThan(0);
  });
});

describe("seed sensitivity", () => {
  it.each(["chrysanthemum", "metatron", "spiral"] as const)(
    "%s geometry depends on seed",
    (geometry) => {
      const p = { ...DEFAULT_PARAMS, geometry };
      expect(ser(p, 10)).not.toBe(ser({ ...p, seed: p.seed + 1 }, 10));
    },
  );
  it("flower geometry is seed-independent (documented current behavior)", () => {
    const p = { ...DEFAULT_PARAMS, geometry: "flower" as const };
    expect(ser(p, 10)).toBe(ser({ ...p, seed: p.seed + 1 }, 10));
  });
});

describe("canonical JSON + SHA-256", () => {
  it("is key-order independent and drops undefined", () => {
    expect(canonical({ b: 1, a: { d: [1, 2], c: null }, u: undefined })).toBe(
      canonical({ a: { c: null, d: [1, 2] }, b: 1 }),
    );
    expect(canonical({ b: 1, a: 2 })).toBe('{"a":2,"b":1}');
  });
  it("rejects undefined and sparse array entries instead of emitting invalid JSON", () => {
    expect(() => canonical([1, undefined, 3])).toThrow(/undefined or sparse array/);
    const sparse = [1, 2, 3];
    delete sparse[1];
    expect(() => canonical(sparse)).toThrow(/undefined or sparse array/);
  });
  it("rejects non-finite numbers", () => {
    expect(() => canonical([NaN])).toThrow(/NaN or Infinity/);
    expect(() => canonical({ value: Infinity })).toThrow(/NaN or Infinity/);
    expect(() => canonical(-Infinity)).toThrow(/NaN or Infinity/);
  });
  it("matches known SHA-256 vector", async () => {
    expect(await sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("receipts", () => {
  const input = { room: "world" as const, params: DEFAULT_PARAMS, frame: 240, image: null };

  it("captures a HASHED receipt with stable digests", async () => {
    const a = await captureReceipt(input);
    const b = await captureReceipt(input);
    expect(a.status).toBe("HASHED");
    expect(a.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(a.digest).toBe(b.digest);
    expect(a.state.geometryDigest).toBe(b.state.geometryDigest);
  });

  it("different frame → different digest", async () => {
    const a = await captureReceipt(input);
    const b = await captureReceipt({ ...input, frame: 241 });
    expect(a.digest).not.toBe(b.digest);
  });

  it("verifies by regenerating geometry", async () => {
    const r = await captureReceipt(input);
    expect(await verifyReceipt(r)).toEqual({ ok: true, detail: expect.any(String) });
  });

  it("detects tampered params", async () => {
    const r = await captureReceipt(input);
    const t = { ...r, state: { ...r.state, params: { ...r.state.params, symmetry: 9 } } };
    const res = await verifyReceipt(t);
    expect(res.ok).toBe(false);
    expect(res.detail).toMatch(/Geometry digest mismatch/);
  });

  it("detects tampered metrics (state digest)", async () => {
    const r = await captureReceipt(input);
    const t = { ...r, state: { ...r.state, metrics: { ...r.state.metrics, primitives: 0 } } };
    const res = await verifyReceipt(t);
    expect(res.ok).toBe(false);
    expect(res.detail).toMatch(/State digest mismatch/);
  });

  it("rejects forged derived metrics even when the attacker recomputes the state digest", async () => {
    const r = await captureReceipt(input);
    const forged = { ...r, state: { ...r.state, metrics: { ...r.state.metrics, primitives: r.state.metrics.primitives + 1 } } };
    forged.digest = await sha256Hex(canonical({ protocolVersion: forged.protocolVersion, ...forged.state }));
    expect(await verifyReceipt(forged)).toEqual({ ok: false, detail: "Derived metrics mismatch" });
  });
  it("rejects forged timeSeconds even when the attacker recomputes the state digest", async () => {
    const r = await captureReceipt(input);
    const forged = { ...r, state: { ...r.state, timeSeconds: r.state.timeSeconds + 1 } };
    forged.digest = await sha256Hex(canonical({ protocolVersion: forged.protocolVersion, ...forged.state }));
    expect(await verifyReceipt(forged)).toEqual({ ok: false, detail: "Derived timeSeconds mismatch" });
  });
  it("rejects unsupported protocol versions even when the attacker recomputes the state digest", async () => {
    const r = await captureReceipt(input);
    const forged = { ...r, protocolVersion: "ASIN-CODEX-PROTOCOL/999" };
    forged.digest = await sha256Hex(canonical({ protocolVersion: forged.protocolVersion, ...forged.state }));
    expect(await verifyReceipt(forged)).toEqual({ ok: false, detail: "Unsupported protocol version: ASIN-CODEX-PROTOCOL/999" });
  });
  it("rejects never-hashed receipts", async () => {
    const r = await captureReceipt(input);
    expect((await verifyReceipt({ ...r, status: "FAILED", digest: null })).ok).toBe(false);
  });
});