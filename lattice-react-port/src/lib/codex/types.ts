export const PROTOCOL_VERSION = "ASIN-CODEX-PROTOCOL/1.2";

export type RoomId = "world" | "glyph" | "lattice" | "protocol";
export type GeometryMode = "chrysanthemum" | "metatron" | "flower" | "spiral";

export type EvidenceLevel =
  "OBSERVED" | "SYMBOLIC" | "SPECIFICATION" | "IMPLEMENTED" | "TESTED" | "UNVERIFIED" | "FAILED";

export const EVIDENCE_LEVELS: { level: EvidenceLevel; meaning: string }[] = [
  { level: "OBSERVED", meaning: "Directly observed input or output; provenance should be retained." },
  { level: "SYMBOLIC", meaning: "A symbolic interpretation or representation, not an external fact." },
  { level: "SPECIFICATION", meaning: "Defined by the protocol or documented design." },
  { level: "IMPLEMENTED", meaning: "Present in the application code; execution is not implied." },
  { level: "TESTED", meaning: "Exercised by a named test with a recorded result." },
  { level: "UNVERIFIED", meaning: "Not yet independently checked against the stated requirement." },
  { level: "FAILED", meaning: "A check failed or the operation did not complete successfully." },
];

export interface FieldParams {
  geometry: GeometryMode;
  depth: number; // 1–12 layers / rings
  density: number; // 12–240 samples per layer
  symmetry: number; // 3–24 fold
  complexity: number; // 1–8 harmonics
  seed: number; // integer, phase offsets
}

export type Primitive =
  | { k: "path"; pts: number[]; closed: boolean; layer: number }
  | { k: "circle"; x: number; y: number; r: number; layer: number };

export interface FieldMetrics {
  primitives: number;
  vertices: number;
  pathLength: number;
  meanRadius: number;
  radialSpread: number;
  rotationDeg: number;
  symmetryOrder: number;
  structuralEntropy: number;
}

export interface LogEntry {
  id: number;
  at: string; // ISO
  frame: number;
  level: "info" | "capture" | "warn" | "error" | "verify";
  message: string;
}

export interface ImageAnalysis {
  status: "OBSERVED" | "FAILED";
  error?: string;
  fileName: string;
  fileSize: number;
  mime: string;
  width: number;
  height: number;
  sha256: string | null;
  meanLuminance: number;
  contrast: number;
  centroid: { x: number; y: number }; // offset from image center, normalized −0.5…0.5
  edgeDensity: number;
  symmetryScores: { order: number; score: number }[];
  bestOrder: number;
}

export interface Receipt {
  id: string;
  protocolVersion: string;
  capturedAt: string;
  status: "HASHED" | "FAILED";
  verification: "UNVERIFIED" | "TESTED" | "FAILED";
  error?: string;
  state: {
    room: RoomId;
    params: FieldParams;
    frame: number;
    timeSeconds: number;
    metrics: FieldMetrics;
    geometryDigest: string | null;
    image: Omit<ImageAnalysis, "symmetryScores"> | null;
  };
  digest: string | null; // SHA-256 over canonical(state)
}

export const DEFAULT_PARAMS: FieldParams = {
  geometry: "chrysanthemum",
  depth: 6,
  density: 96,
  symmetry: 8,
  complexity: 3,
  seed: 108,
};

export const PARAM_LIMITS = {
  depth: { min: 1, max: 12, step: 1, label: "Depth", hint: "Layers / rings" },
  density: { min: 12, max: 240, step: 4, label: "Density", hint: "Samples per layer" },
  symmetry: { min: 3, max: 24, step: 1, label: "Symmetry", hint: "Rotational fold" },
  complexity: { min: 1, max: 8, step: 1, label: "Complexity", hint: "Harmonic layers" },
} as const;

export const ROOMS: { id: RoomId; label: string; short: string; blurb: string }[] = [
  { id: "world", label: "DMT WORLD", short: "World", blurb: "Primary spatial field renderer" },
  { id: "glyph", label: "GLYPH LAB", short: "Glyph", blurb: "Seed-derived glyph variants" },
  { id: "lattice", label: "LATTICE", short: "Lattice", blurb: "Field over triangular lattice" },
  { id: "protocol", label: "PROTOCOL", short: "Protocol", blurb: "Evidence levels & receipts" },
];

export const GEOMETRIES: { id: GeometryMode; label: string }[] = [
  { id: "chrysanthemum", label: "Chrysanthemum" },
  { id: "metatron", label: "Metatron" },
  { id: "flower", label: "Flower of Life" },
  { id: "spiral", label: "Spiral" },
];