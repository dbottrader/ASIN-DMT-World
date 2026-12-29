# Glyph Lattice Atlas

A local-first React application for exploring deterministic geometric fields, recording reproducible state receipts, and verifying those receipts by regenerating the geometry.

## Run

```bash
npm install
npm run dev
```

Open the Vite URL printed in the terminal. Production build: `npm run build`. Tests: `npm test`.

## Included

- Four field families: Chrysanthemum, Metatron, Flower of Life, and Spiral.
- World, Glyph, Lattice, and Protocol workspaces.
- Live animation, pause, single-frame stepping, reset, and deterministic seed control.
- Field metrics and PNG export.
- Optional formation-image upload with local pixel measurements, image SHA-256, centroid estimate, and symmetry comparison.
- State receipt capture with canonical JSON, geometry SHA-256, state SHA-256, regeneration-based verification, restore, and JSON/TXT export.
- Session activity log export and explicit evidence-level definitions.

## Evidence boundary

This is the runnable React implementation of the preserved port snapshot. The geometry generator is deterministic application code, not a claim of source fidelity to the original Lovable/HTML implementation. The previously recorded 40-vector comparison was 0 MATCH / 32 DIVERGENT / 8 MISSING; this build does not upgrade that result. The original HTML algorithms and acceptance harness remain authoritative for a source-faithful port.

Image measurements are descriptive pixel statistics, not semantic recognition. A rendered pattern or receipt does not establish external entities, places, or phenomenological claims.

## Protocol

Receipts use `ASIN-CODEX-PROTOCOL/1.2`. Verification regenerates the geometry from captured parameters and frame, then checks both the geometry digest and canonical state digest. Receipts are held in browser memory for the current session; export JSON to retain them.

## Project layout

- `src/lib/codex/geometry.ts` — deterministic geometry and metrics
- `src/lib/codex/receipt.ts` — canonicalization, SHA-256, capture, verification, export
- `src/lib/codex/image-analysis.ts` — local image measurements
- `src/hooks/use-codex.ts` — session state and animation loop
- `src/components/codex/FieldRenderer.tsx` — responsive canvas renderer
- `src/App.tsx` — complete application interface
