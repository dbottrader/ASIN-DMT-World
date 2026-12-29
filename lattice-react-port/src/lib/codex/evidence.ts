import type { EvidenceLevel } from "./types";

export const EVIDENCE_LEVELS: { level: EvidenceLevel; meaning: string }[] = [
  {
    level: "OBSERVED",
    meaning: "Directly measured in this session (pixel statistics, frame counts, hashes).",
  },
  {
    level: "SYMBOLIC",
    meaning: "Interpretive mapping or metaphor. Meaningful as a model, not a factual claim.",
  },
  {
    level: "SPECIFICATION",
    meaning: "Described in the source protocol but not necessarily built here.",
  },
  { level: "IMPLEMENTED", meaning: "Exists as working code in this application." },
  {
    level: "TESTED",
    meaning: "Implemented and checked in this session (e.g. receipt regenerated and re-hashed).",
  },
  { level: "UNVERIFIED", meaning: "Claimed or plausible, but no check has been performed." },
  { level: "FAILED", meaning: "A check was attempted and did not pass, or an operation errored." },
];

export const CLAIMS: { claim: string; level: EvidenceLevel; note: string }[] = [
  {
    claim: "Geometry is deterministic for given parameters + frame",
    level: "IMPLEMENTED",
    note: "Becomes TESTED when a receipt verifies.",
  },
  {
    claim: "SHA-256 digest of captured state",
    level: "IMPLEMENTED",
    note: "Web Crypto; FAILED if unavailable.",
  },
  {
    claim: "Formation-image centroid & symmetry measurements",
    level: "OBSERVED",
    note: "Pixel statistics only.",
  },
  {
    claim: "Geometry resembles reported DMT visual phenomenology",
    level: "SYMBOLIC",
    note: "Analogy drawn from first-person reports.",
  },
  {
    claim: "Rooms (World, Glyph, Lattice) correspond to experiential states",
    level: "SYMBOLIC",
    note: "Organizing metaphor.",
  },
  {
    claim: "Entities perceived under DMT exist externally",
    level: "UNVERIFIED",
    note: "Not supported by anything this app does.",
  },
  {
    claim: "This visualization is proof of any external reality",
    level: "FAILED",
    note: "Category error — a rendering cannot prove that.",
  },
];