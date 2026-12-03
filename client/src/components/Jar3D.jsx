import { useEffect, useRef, useState } from "react";
import { createJar, webglSupported } from "../lib/jar.js";

/**
 * The 3D SWASTIK jar. `stateRef.current.progress` (0..1) drives a 360° spin and `.lid` (0..1) opens the lid;
 * the parent page tweens both.
 */
export default function Jar3D({ stateRef, fallbackRef }) {
  const canvasRef = useRef(null);
  const [mode, setMode] = useState("loading"); // loading | ready | fallback

  useEffect(() => {
    if (!webglSupported()) { setMode("fallback"); return; }
    let dispose;
    try {
      dispose = createJar(canvasRef.current, stateRef.current, () => setMode("ready"));
    } catch (e) {
      console.warn("3D jar unavailable:", e);
      setMode("fallback");
    }
    return () => dispose && dispose();
  }, [stateRef]);

  return (
    <div className={"jar-stage is-" + mode}>
      <div className="jar-glow" aria-hidden="true" />
      <canvas ref={canvasRef} className="jar-canvas" role="img" aria-label="3D SWASTIK pickle jar that rotates as you scroll" />
      {mode === "fallback" && (
        <div className="jar-fallback" ref={fallbackRef} aria-hidden="true">
          <svg viewBox="0 0 200 260">
            <rect x="52" y="10" width="96" height="34" rx="8" fill="#8C0037" />
            <path d="M44 50h112c10 0 16 8 16 18v164c0 12-10 22-22 22H50c-12 0-22-10-22-22V68c0-10 6-18 16-18z" fill="#D9480F" stroke="#FFCD7C" strokeWidth="4" />
            <rect x="28" y="110" width="144" height="80" fill="#EF9300" />
            <text x="100" y="158" textAnchor="middle" fontFamily="Fraunces, serif" fontWeight="800" fontSize="25" fill="#8C0037">SWASTIK</text>
          </svg>
        </div>
      )}
    </div>
  );
}
