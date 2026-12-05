"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { FACE_PATHS, faceCrop, MapMarker, ZONES, Crop } from "@/lib/glow/face-map";

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm";
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

type Point = { x: number; y: number };
type Landmarker = { detect(img: HTMLImageElement): { faceLandmarks: Point[][] } };

let landmarkerPromise: Promise<Landmarker> | null = null;

/** Loads the face model once per visit. Runs in the browser: the photo is not uploaded for this. */
function getLandmarker(): Promise<Landmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
      const files = await FilesetResolver.forVisionTasks(WASM);
      return (await FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: MODEL, delegate: "CPU" },
        runningMode: "IMAGE",
        numFaces: 1,
      })) as unknown as Landmarker;
    })();
    landmarkerPromise.catch(() => (landmarkerPromise = null));
  }
  return landmarkerPromise;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);

type Mapped = { points: Point[]; aspect: number; crop: Crop };

const SEVERITY: Record<MapMarker["severity"], { pill: string; label: string }> = {
  mild: { pill: "pill-mild", label: "Mild" },
  moderate: { pill: "pill-moderate", label: "Worth treating" },
};

function Pin({ n, left, top, delay }: { n: number; left: string; top: string; delay: number }) {
  return (
    <motion.span
      initial={{ opacity: 0, scale: 0.4 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-pink text-white text-[13px] font-bold flex items-center justify-center ring-2 ring-white shadow-[0_2px_8px_rgba(43,32,38,0.35)]"
      style={{ left, top }}
      aria-hidden="true"
    >
      {n}
    </motion.span>
  );
}

/** Line drawing of a face, used when there is no photo or the face could not be found. */
function DrawnFace() {
  return (
    <svg viewBox="0 0 300 400" className="absolute inset-0 w-full h-full" aria-hidden="true">
      <g fill="none" stroke="#B9939F" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d={FACE_PATHS.head} fill="#FFFFFF" fillOpacity="0.55" />
        {FACE_PATHS.features.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}

export default function FaceMap({ imageDataUrl, markers }: { imageDataUrl: string | null; markers: MapMarker[] }) {
  const [mapped, setMapped] = useState<Mapped | null>(null);
  const [status, setStatus] = useState<"mapping" | "photo" | "drawn">(imageDataUrl ? "mapping" : "drawn");

  useEffect(() => {
    if (!imageDataUrl) {
      setStatus("drawn");
      return;
    }
    let live = true;
    setStatus("mapping");
    (async () => {
      try {
        const [img, lm] = await Promise.all([loadImage(imageDataUrl), withTimeout(getLandmarker(), 15000)]);
        const face = lm.detect(img).faceLandmarks?.[0];
        if (!live) return;
        if (!face?.length) return setStatus("drawn");
        const aspect = img.naturalWidth / img.naturalHeight;
        setMapped({ points: face, aspect, crop: faceCrop(face, aspect) });
        setStatus("photo");
      } catch {
        if (live) setStatus("drawn");
      }
    })();
    return () => {
      live = false;
    };
  }, [imageDataUrl]);

  const pct = (v: number) => `${(v * 100).toFixed(2)}%`;
  const zoneOf = (id: MapMarker["zone"]) => ZONES.find((z) => z.id === id)!;

  return (
    <section className="space-y-4" aria-labelledby="skin-map">
      <div className="space-y-1">
        <h2 id="skin-map" className="font-heading text-[1.5rem] leading-tight text-dark">Your skin map</h2>
        <p className="text-[14px] text-gray">
          {status === "drawn" && !imageDataUrl
            ? "Where your answers point to, and what treats it."
            : "What we found on your face, and what treats it."}
        </p>
      </div>

      <div
        className="relative mx-auto w-full max-w-[320px] overflow-hidden rounded-[18px] bg-blush"
        style={{ aspectRatio: "3 / 4" }}
        data-testid="face-map"
        data-mode={status}
      >
        {status !== "drawn" && imageDataUrl && (
          <img
            src={imageDataUrl}
            alt="Your selfie with your skin map"
            className="absolute max-w-none transition-opacity duration-500"
            style={
              mapped
                ? {
                    width: pct(1 / mapped.crop.w),
                    height: pct(1 / mapped.crop.h),
                    left: pct(-mapped.crop.x / mapped.crop.w),
                    top: pct(-mapped.crop.y / mapped.crop.h),
                  }
                : { inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0.6 }
            }
          />
        )}
        {status === "drawn" && <DrawnFace />}

        {status === "mapping" && (
          <div className="absolute inset-0 flex items-end justify-center pb-5">
            <span className="rounded-full bg-white/90 px-3 py-1.5 text-[13px] font-semibold text-dark">Mapping your face…</span>
          </div>
        )}

        {status === "photo" && mapped && (
          <>
            {/* Faint mesh dots: the scan look, quiet enough not to cover the skin. */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
              {mapped.points
                .filter((_, i) => i % 9 === 0)
                .map((p, i) => (
                  <circle
                    key={i}
                    cx={pct((p.x - mapped.crop.x) / mapped.crop.w)}
                    cy={pct((p.y - mapped.crop.y) / mapped.crop.h)}
                    r="1.1"
                    fill="white"
                    opacity="0.45"
                  />
                ))}
            </svg>
            {markers.map((m, i) => {
              const p = mapped.points[zoneOf(m.zone).landmark];
              if (!p) return null;
              return (
                <Pin
                  key={m.n}
                  n={m.n}
                  left={pct((p.x - mapped.crop.x) / mapped.crop.w)}
                  top={pct((p.y - mapped.crop.y) / mapped.crop.h)}
                  delay={0.2 + i * 0.12}
                />
              );
            })}
          </>
        )}

        {status === "drawn" &&
          markers.map((m, i) => {
            const z = zoneOf(m.zone);
            return <Pin key={m.n} n={m.n} left={pct(z.drawn.x)} top={pct(z.drawn.y)} delay={0.2 + i * 0.12} />;
          })}
      </div>

      {markers.length === 0 ? (
        <p className="text-[15px] text-dark/80">Your skin is looking healthy. Your plan keeps it glowing through the holidays.</p>
      ) : (
        <ol className="rounded-[18px] bg-white border border-line divide-y divide-line" data-testid="face-map-legend">
          {markers.map((m) => (
            <li key={m.n} className="flex gap-3 px-4 py-3">
              <span className="mt-0.5 w-6 h-6 flex-shrink-0 rounded-full bg-pink text-white text-[12px] font-bold flex items-center justify-center">
                {m.n}
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[15px] text-dark">
                    {m.zoneLabel}: {m.dimensionName.toLowerCase()}
                  </span>
                  <span className={`${SEVERITY[m.severity].pill} whitespace-nowrap flex-shrink-0`}>{SEVERITY[m.severity].label}</span>
                </div>
                <p className="text-[14px] leading-snug">
                  {m.treatment?.inPackage && <span className="font-semibold text-pine">Treated by {m.treatment.name}</span>}
                  {m.treatment && !m.treatment.inPackage && (
                    <span className="text-gray">The Ultimate package adds {m.treatment.name} for this</span>
                  )}
                  {!m.treatment && <span className="text-gray">We&apos;ll look at this with you at your consultation</span>}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
