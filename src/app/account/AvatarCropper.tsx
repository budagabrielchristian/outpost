"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Loader2, Minus, Move, Plus } from "lucide-react";
import { Button } from "@/components/ui";

const VIEW = 280; // on-screen crop square, px
const OUT = 256; // saved picture, px

type Pos = { x: number; y: number };

/** Drag to position, slider to zoom; resolves the visible square as a 256px WebP. */
export function AvatarCropper({ file, onCancel, onSave }: { file: File; onCancel: () => void; onSave: (blob: Blob) => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState<Pos>({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);
  const drag = useRef<{ px: number; py: number; start: Pos } | null>(null);

  useEffect(() => {
    let live = true;
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      if (!live) return;
      const s = VIEW / Math.min(im.naturalWidth, im.naturalHeight);
      setPos({ x: (VIEW - im.naturalWidth * s) / 2, y: (VIEW - im.naturalHeight * s) / 2 });
      setImg(im);
    };
    im.onerror = () => live && setError("Couldn't read that image.");
    im.src = url;
    return () => {
      live = false;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const base = img ? VIEW / Math.min(img.naturalWidth, img.naturalHeight) : 1;
  const scale = base * zoom;
  const w = img ? img.naturalWidth * scale : VIEW;
  const h = img ? img.naturalHeight * scale : VIEW;
  const clamp = (p: Pos, ww = w, hh = h): Pos => ({
    x: Math.min(0, Math.max(VIEW - ww, p.x)),
    y: Math.min(0, Math.max(VIEW - hh, p.y)),
  });

  const changeZoom = (z: number) => {
    if (!img) return;
    const nz = Math.min(4, Math.max(1, z));
    const ns = base * nz;
    // keep the centre of the square on the same spot of the picture
    const cx = (VIEW / 2 - pos.x) / scale;
    const cy = (VIEW / 2 - pos.y) / scale;
    setZoom(nz);
    setPos(clamp({ x: VIEW / 2 - cx * ns, y: VIEW / 2 - cy * ns }, img.naturalWidth * ns, img.naturalHeight * ns));
  };

  const save = () => {
    if (!img) return;
    setSaving(true);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = OUT;
    const side = VIEW / scale;
    canvas.getContext("2d")!.drawImage(img, -pos.x / scale, -pos.y / scale, side, side, 0, 0, OUT, OUT);
    canvas.toBlob(
      (b) => {
        if (b) onSave(b);
        else {
          setSaving(false);
          setError("Couldn't save that image.");
        }
      },
      "image/webp",
      0.9,
    );
  };

  return (
    <motion.div
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      onClick={onCancel}
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
        className="card w-full max-w-sm rounded-3xl p-6"
        role="dialog"
        aria-label="Position your picture"
      >
        <h2 className="text-lg font-semibold">Position your picture</h2>
        <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted">
          <Move size={13} /> Drag to move, slide to zoom.
        </p>

        <div
          className="relative mx-auto mt-5 cursor-grab touch-none select-none overflow-hidden rounded-[30%] border border-line bg-surface-2 active:cursor-grabbing"
          style={{ width: VIEW, height: VIEW }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { px: e.clientX, py: e.clientY, start: pos };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (d) setPos(clamp({ x: d.start.x + e.clientX - d.px, y: d.start.y + e.clientY - d.py }));
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onWheel={(e) => changeZoom(zoom - e.deltaY * 0.0015)}
        >
          {img ? (
            // eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file
            <img
              src={img.src}
              alt=""
              draggable={false}
              className="absolute left-0 top-0 max-w-none"
              style={{ width: w, height: h, transform: `translate(${pos.x}px, ${pos.y}px)` }}
            />
          ) : (
            <div className="grid h-full place-items-center text-faint">{error ? null : <Loader2 className="animate-spin" />}</div>
          )}
        </div>

        <div className="mt-5 flex items-center gap-3">
          <button type="button" onClick={() => changeZoom(zoom - 0.25)} className="text-muted hover:text-text" aria-label="Zoom out">
            <Minus size={16} />
          </button>
          <input
            type="range"
            min={1}
            max={4}
            step={0.01}
            value={zoom}
            onChange={(e) => changeZoom(Number(e.target.value))}
            className="flex-1 accent-[var(--accent)]"
            aria-label="Zoom"
          />
          <button type="button" onClick={() => changeZoom(zoom + 0.25)} className="text-muted hover:text-text" aria-label="Zoom in">
            <Plus size={16} />
          </button>
        </div>

        {error && <p className="mt-3 text-sm text-danger">{error}</p>}

        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" variant="primary" onClick={save} disabled={!img || saving}>
            {saving && <Loader2 size={15} className="animate-spin" />} Save picture
          </Button>
        </div>
      </motion.div>
    </motion.div>
  );
}
