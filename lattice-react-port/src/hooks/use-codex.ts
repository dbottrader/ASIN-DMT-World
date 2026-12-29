import { useCallback, useEffect, useReducer, useRef } from "react";
import { analyzeImage } from "@/lib/codex/image-analysis";
import { captureReceipt, hasCrypto, verifyReceipt } from "@/lib/codex/receipt";
import {
  DEFAULT_PARAMS,
  type FieldParams,
  type ImageAnalysis,
  type LogEntry,
  type Receipt,
  type RoomId,
} from "@/lib/codex/types";

export interface CodexState {
  room: RoomId;
  params: FieldParams;
  frame: number;
  running: boolean;
  log: LogEntry[];
  receipts: Receipt[];
  image: ImageAnalysis | null;
  imageUrl: string | null;
  showImageOverlay: boolean;
  busy: boolean;
}

type Action =
  | { type: "room"; room: RoomId }
  | { type: "params"; patch: Partial<FieldParams> }
  | { type: "tick"; n: number }
  | { type: "run"; running: boolean }
  | { type: "reset" }
  | { type: "log"; entry: Omit<LogEntry, "id" | "at" | "frame"> }
  | { type: "receipt"; receipt: Receipt }
  | { type: "receiptUpdate"; id: string; verification: Receipt["verification"] }
  | { type: "image"; image: ImageAnalysis | null; url: string | null }
  | { type: "overlay"; on: boolean }
  | { type: "busy"; on: boolean };

let logId = 0;

function reducer(s: CodexState, a: Action): CodexState {
  switch (a.type) {
    case "room":
      return { ...s, room: a.room };
    case "params":
      return { ...s, params: { ...s.params, ...a.patch } };
    case "tick":
      return { ...s, frame: s.frame + a.n };
    case "run":
      return { ...s, running: a.running };
    case "reset":
      return { ...s, frame: 0, running: false };
    case "log":
      return {
        ...s,
        log: [
          { ...a.entry, id: ++logId, at: new Date().toISOString(), frame: s.frame },
          ...s.log,
        ].slice(0, 500),
      };
    case "receipt":
      return { ...s, receipts: [a.receipt, ...s.receipts] };
    case "receiptUpdate":
      return {
        ...s,
        receipts: s.receipts.map((r) =>
          r.id === a.id ? { ...r, verification: a.verification } : r,
        ),
      };
    case "image":
      return {
        ...s,
        image: a.image,
        imageUrl: a.url,
        showImageOverlay: !!a.url && a.image?.status === "OBSERVED",
      };
    case "overlay":
      return { ...s, showImageOverlay: a.on };
    case "busy":
      return { ...s, busy: a.on };
  }
}

const initial: CodexState = {
  room: "world",
  params: DEFAULT_PARAMS,
  frame: 0,
  running: false,
  log: [],
  receipts: [],
  image: null,
  imageUrl: null,
  showImageOverlay: false,
  busy: false,
};

export function useCodex(reducedMotion: boolean) {
  const [state, dispatch] = useReducer(reducer, initial);
  const stateRef = useRef(state);
  stateRef.current = state;

  const log = useCallback(
    (level: LogEntry["level"], message: string) =>
      dispatch({ type: "log", entry: { level, message } }),
    [],
  );

  useEffect(() => {
    log(
      "info",
      "Codex session opened. Visualization is a model, not evidence of external entities.",
    );
    if (!hasCrypto()) log("error", "Web Crypto unavailable — hashing will be marked FAILED.");
  }, [log]);

  // Animation loop: one frame per tick at 60fps; reduced motion advances at 1/10 rate.
  useEffect(() => {
    if (!state.running) return;
    let raf = 0,
      last = performance.now(),
      acc = 0;
    const interval = reducedMotion ? 1000 / 6 : 1000 / 60;
    const loop = (now: number) => {
      acc += now - last;
      last = now;
      if (acc >= interval) {
        dispatch({ type: "tick", n: 1 });
        acc = acc % interval;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [state.running, reducedMotion]);

  const actions = {
    setRoom: (room: RoomId) => {
      dispatch({ type: "room", room });
      log("info", `Entered room ${room.toUpperCase()}`);
    },
    setParams: (patch: Partial<FieldParams>) => dispatch({ type: "params", patch }),
    commitParam: (patch: Partial<FieldParams>) =>
      log(
        "info",
        `Set ${Object.entries(patch)
          .map(([k, v]) => `${k}=${v}`)
          .join(", ")}`,
      ),
    toggleRun: () => {
      const next = !stateRef.current.running;
      dispatch({ type: "run", running: next });
      log("info", next ? "RUN" : `PAUSE at frame ${stateRef.current.frame}`);
    },
    step: () => {
      dispatch({ type: "run", running: false });
      dispatch({ type: "tick", n: 1 });
      log("info", `STEP → frame ${stateRef.current.frame + 1}`);
    },
    reset: () => {
      dispatch({ type: "reset" });
      log("info", "RESET → frame 0");
    },
    capture: async () => {
      const s = stateRef.current;
      dispatch({ type: "busy", on: true });
      const r = await captureReceipt({
        room: s.room,
        params: s.params,
        frame: s.frame,
        image: s.image,
      });
      dispatch({ type: "receipt", receipt: r });
      dispatch({ type: "busy", on: false });
      if (r.status === "HASHED")
        log("capture", `Captured ${r.id} · sha256 ${r.digest!.slice(0, 16)}…`);
      else log("error", `Capture ${r.id} FAILED: ${r.error}`);
      return r;
    },
    verify: async (r: Receipt) => {
      const res = await verifyReceipt(r);
      dispatch({ type: "receiptUpdate", id: r.id, verification: res.ok ? "TESTED" : "FAILED" });
      log(
        res.ok ? "verify" : "error",
        `Verify ${r.id}: ${res.ok ? "TESTED" : "FAILED"} — ${res.detail}`,
      );
      return res;
    },
    restore: (r: Receipt) => {
      dispatch({ type: "run", running: false });
      dispatch({ type: "params", patch: r.state.params });
      dispatch({ type: "room", room: r.state.room });
      dispatch({ type: "tick", n: r.state.frame - stateRef.current.frame });
      log("info", `Restored state from ${r.id} (frame ${r.state.frame})`);
    },
    uploadImage: async (file: File) => {
      dispatch({ type: "busy", on: true });
      log("info", `Analyzing formation image "${file.name}"…`);
      const prev = stateRef.current.imageUrl;
      if (prev) URL.revokeObjectURL(prev);
      const a = await analyzeImage(file);
      dispatch({
        type: "image",
        image: a,
        url: a.status === "OBSERVED" ? URL.createObjectURL(file) : null,
      });
      dispatch({ type: "busy", on: false });
      if (a.status === "OBSERVED")
        log(
          "info",
          `Image OBSERVED: centroid (${a.centroid.x}, ${a.centroid.y}), best symmetry ${a.bestOrder}-fold`,
        );
      else log("error", `Image analysis FAILED: ${a.error}`);
    },
    clearImage: () => {
      if (stateRef.current.imageUrl) URL.revokeObjectURL(stateRef.current.imageUrl);
      dispatch({ type: "image", image: null, url: null });
      log("info", "Formation image removed");
    },
    setOverlay: (on: boolean) => dispatch({ type: "overlay", on }),
    adoptImageSymmetry: () => {
      const img = stateRef.current.image;
      if (img?.bestOrder) {
        dispatch({ type: "params", patch: { symmetry: img.bestOrder } });
        log("info", `Symmetry set to ${img.bestOrder} from image measurement`);
      }
    },
  };

  return { state, actions };
}