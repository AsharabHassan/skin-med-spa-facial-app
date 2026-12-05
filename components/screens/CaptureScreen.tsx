"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useApp } from "@/lib/store";
import StepBar from "@/components/glow/StepBar";
import { useCamera } from "@/hooks/useCamera";
import { fileToDataUrl } from "@/lib/image";

export default function CaptureScreen() {
  const { dispatch } = useApp();
  const { videoRef, canvasRef, isActive, error, startCamera, stopCamera, capturePhoto } = useCamera();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    startCamera();
    return () => { stopCamera(); };
  }, [startCamera, stopCamera]);

  function handleCapture() {
    const dataUrl = capturePhoto();
    if (dataUrl) {
      dispatch({ type: "SET_IMAGE", imageDataUrl: dataUrl });
      dispatch({ type: "SET_SCREEN", screen: "analyzing" });
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadError(null);
    try {
      const dataUrl = await fileToDataUrl(file);
      stopCamera();
      dispatch({ type: "SET_IMAGE", imageDataUrl: dataUrl });
      dispatch({ type: "SET_SCREEN", screen: "analyzing" });
    } catch {
      setUploadError("We couldn't read that photo. Please try another one.");
    }
  }

  function handleSkip() {
    stopCamera();
    dispatch({ type: "SET_SCREEN", screen: "questions" });
  }

  return (
    <div className="screen items-center gap-5">
      <StepBar step={1} />
      {/* Header */}
      <div className="flex items-start justify-between w-full">
        <div>
          <h1 className="font-heading text-[2rem] text-dark leading-[1.1]">
            Take a quick selfie
          </h1>
        </div>
        <button
          className="link-quiet text-[14px] mt-1 flex-shrink-0"
          onClick={() => dispatch({ type: "SET_SCREEN", screen: "landing" })}
        >
          Back
        </button>
      </div>

      {/* Instruction strip */}
      <div className="w-full flex items-center justify-between">
        {["Face forward", "Good lighting", "No glasses"].map((tip) => (
          <span key={tip} className="font-mono text-[12px] text-gray tracking-wide">{tip}</span>
        ))}
      </div>

      {/* Viewfinder */}
      <div className="relative w-full" style={{ aspectRatio: "3/4" }}>
        {/* Corner marks */}
        <div className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-pink/50 z-10 rounded-tl" />
        <div className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-pink/50 z-10 rounded-tr" />
        <div className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-pink/50 z-10 rounded-bl" />
        <div className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-pink/50 z-10 rounded-br" />
        <div className="absolute inset-0 border border-gray-200 z-10 pointer-events-none rounded-xl" />

        {/* Camera feed */}
        <div className="absolute inset-2 overflow-hidden bg-gray-50 rounded-lg">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`absolute inset-0 w-full h-full object-cover scale-x-[-1] transition-opacity duration-500 ${isActive ? "opacity-100" : "opacity-0"}`}
          />

          {/* Scan line */}
          {isActive && (
            <div
              className="absolute inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-pink/60 to-transparent pointer-events-none animate-scan"
              style={{ top: "20%" }}
            />
          )}

          {/* Oval face guide */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="border border-pink/30 rounded-full" style={{ width: "60%", height: "76%" }} />
          </div>

          {/* Error */}
          {error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 bg-white/90">
              <p className="font-mono text-[13px] text-gray text-center">{error}</p>
              <button className="btn-pink px-6 py-3" onClick={() => fileInputRef.current?.click()}>
                Upload a Selfie
              </button>
            </div>
          )}

          {/* Loading */}
          {!isActive && !error && (
            <div className="absolute inset-0 flex items-center justify-center">
              <motion.p
                animate={{ opacity: [0.3, 0.8, 0.3] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                className="font-mono text-[13px] text-gray"
              >
                Starting camera…
              </motion.p>
            </div>
          )}
        </div>
      </div>

      {/* Hidden canvas */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Capture button */}
      {isActive && (
        <motion.button
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="btn-pink w-full"
          onClick={handleCapture}
        >
          Capture Photo
        </motion.button>
      )}

      {/* Upload fallback: works where the live camera is blocked (e.g. Facebook/Instagram in-app browser) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleUpload}
      />
      {!error && (
        <button className="btn-outline w-full" onClick={() => fileInputRef.current?.click()}>
          Upload a photo instead
        </button>
      )}
      {uploadError && (
        <p className="font-mono text-[13px] text-red-400 text-center">{uploadError}</p>
      )}

      <button
        className="font-mono text-[13px] text-gray tracking-wide underline underline-offset-4 hover:text-pink transition-colors"
        onClick={handleSkip}
      >
        No photo? Answer 3 quick questions instead
      </button>
    </div>
  );
}
