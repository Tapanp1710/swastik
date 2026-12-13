import { useEffect, useState } from "react";

/* A word that swaps between spellings (e.g. "Telugu" ⇄ "తెలుగు") like a split-flap board: every 5–10 s each letter
   rifles through random characters, flips over and settles, left to right. Screen readers always get the first word. */
const POOL = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "తె", "లు", "గు", "క", "మ", "రా", "నో", "రూ", "రే", "ప", "స", "డి"];
const split = (w) => (typeof Intl !== "undefined" && Intl.Segmenter
  ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(w)].map((s) => s.segment)
  : Array.from(w));
const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const toSlots = (glyphs) => glyphs.map((g) => ({ g, v: 0 }));

// only slots whose letter changed get a new version, so only they replay the flip
const update = (slots, glyphs) => {
  const n = Math.max(slots.length, glyphs.length);
  const out = [];
  for (let i = 0; i < n; i++) {
    const g = glyphs[i];
    if (g === undefined) continue; // slot removed (shorter word)
    const prev = slots[i];
    out.push(prev && prev.g === g ? prev : { g, v: (prev?.v || 0) + 1 });
  }
  return out;
};

export default function FlipWord({ words }) {
  const [slots, setSlots] = useState(() => toSlots(split(words[0])));

  useEffect(() => {
    let index = 0, frameTimer = 0, waitTimer = 0, alive = true;
    const schedule = () => { waitTimer = setTimeout(swap, 5000 + Math.random() * 5000); };
    const swap = () => {
      if (!alive) return;
      index = (index + 1) % words.length;
      const target = split(words[index]);
      if (reduced()) { setSlots((s) => update(s, target)); schedule(); return; }
      const count = Math.max(target.length, split(words[(index + words.length - 1) % words.length]).length);
      let frame = 0;
      const step = () => {
        frame += 1;
        const next = [];
        for (let j = 0; j < count; j++) {
          if (frame >= 4 + j * 2) { if (j < target.length) next.push(target[j]); } // settle left to right
          else next.push(POOL[Math.floor(Math.random() * POOL.length)]);
        }
        setSlots((s) => update(s, next));
        if (frame < 4 + count * 2) frameTimer = setTimeout(step, 70);
        else schedule();
      };
      step();
    };
    schedule();
    return () => { alive = false; clearTimeout(frameTimer); clearTimeout(waitTimer); };
  }, [words]);

  return (
    <span className="flip-word" aria-label={words[0]} role="text">
      {slots.map((s, i) => <span key={i + "-" + s.v} className="flip-glyph" aria-hidden="true">{s.g}</span>)}
    </span>
  );
}
