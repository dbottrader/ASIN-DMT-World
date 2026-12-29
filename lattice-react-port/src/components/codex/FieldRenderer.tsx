import { useEffect, useMemo, useRef } from "react";
import { generateField } from "@/lib/codex/geometry";
import type { FieldParams, ImageAnalysis, Primitive, RoomId } from "@/lib/codex/types";

interface Props {
  params: FieldParams;
  frame: number;
  room: RoomId;
  imageUrl?: string | null;
  image?: ImageAnalysis | null;
  showImage?: boolean;
  className?: string;
  label?: string;
  compact?: boolean;
}

function readPalette(el: HTMLElement) {
  const cs = getComputedStyle(el);
  const v = (n: string) => cs.getPropertyValue(n).trim();
  return {
    bg: v("--field-bg"),
    layers: [v("--field-a"), v("--field-b"), v("--field-c")],
    core: v("--field-core"),
    grid: v("--field-grid"),
  };
}

export function drawPrimitives(
  ctx: CanvasRenderingContext2D,
  size: number,
  prims: Primitive[],
  pal: ReturnType<typeof readPalette>,
  compact = false,
) {
  const c = size / 2;
  const s = size * 0.48;
  ctx.lineJoin = "round";
  for (const p of prims) {
    const color = p.layer < 0 ? pal.grid : p.layer === 0 ? pal.core : pal.layers[p.layer % 3]!;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.globalAlpha = p.layer < 0 ? 0.35 : 0.85;
    ctx.lineWidth = compact ? 1 : Math.max(1, size / 700) * (p.layer === 0 ? 1.4 : 1);
    ctx.beginPath();
    if (p.k === "circle") {
      const r = p.r * s;
      ctx.arc(c + p.x * s, c + p.y * s, r, 0, Math.PI * 2);
      if (r < 3) ctx.fill();
      else ctx.stroke();
    } else {
      ctx.moveTo(c + p.pts[0]! * s, c + p.pts[1]! * s);
      for (let i = 2; i < p.pts.length; i += 2)
        ctx.lineTo(c + p.pts[i]! * s, c + p.pts[i + 1]! * s);
      if (p.closed) ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

/** Centered, DPR-aware square canvas renderer for the Codex field. */
export function FieldRenderer({
  params,
  frame,
  room,
  imageUrl,
  image,
  showImage,
  className,
  label,
  compact,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const sizeRef = useRef(0);
  const prims = useMemo(() => generateField(params, frame, room), [params, frame, room]);

  const draw = () => {
    const canvas = canvasRef.current,
      wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const size = sizeRef.current;
    if (!size) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pal = readPalette(wrap);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, size, size);
    const img = imgRef.current;
    if (showImage && img && img.complete && image) {
      // Center the formation on its measured centroid, fit to field.
      const fit = (size * 0.96) / Math.max(img.naturalWidth, img.naturalHeight);
      const w = img.naturalWidth * fit,
        h = img.naturalHeight * fit;
      ctx.globalAlpha = 0.45;
      ctx.drawImage(
        img,
        size / 2 - w / 2 - image.centroid.x * w,
        size / 2 - h / 2 - image.centroid.y * h,
        w,
        h,
      );
      ctx.globalAlpha = 1;
    }
    drawPrimitives(ctx, size, prims, pal, compact);
  };

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(([e]) => {
      if (!e) return;
      sizeRef.current = Math.floor(
        Math.min(e.contentRect.width, e.contentRect.height || e.contentRect.width),
      );
      if (canvasRef.current) {
        canvasRef.current.style.width = `${sizeRef.current}px`;
        canvasRef.current.style.height = `${sizeRef.current}px`;
      }
      draw();
    });
    ro.observe(wrap);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!imageUrl) {
      imgRef.current = null;
      draw();
      return;
    }
    const img = new Image();
    img.onload = () => draw();
    img.src = imageUrl;
    imgRef.current = img;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageUrl]);

  useEffect(draw);

  return (
    <div
      ref={wrapRef}
      className={`flex aspect-square w-full items-center justify-center ${className ?? ""}`}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={
          label ??
          `${params.geometry} field, ${params.symmetry}-fold symmetry, depth ${params.depth}, frame ${frame}${room === "lattice" ? ", lattice overlay" : ""}`
        }
        className="rounded-full"
      />
    </div>
  );
}