import { useEffect, useLayoutEffect, useRef, useState } from "react";

/* A word that gently changes spelling (e.g. "Telugu" ⇄ "తెలుగు") every 6–9 s.
   Letters of the outgoing word drift up and soften away while the new word's letters rise into focus, one after
   another; the word's width glides between the two spellings so the rest of the line moves smoothly too.
   Screen readers always get the first word. */
const split = (w) => (typeof Intl !== "undefined" && Intl.Segmenter
  ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(w)].map((s) => s.segment)
  : Array.from(w));

export default function FlipWord({ words }) {
  const [{ active, prev }, setState] = useState({ active: 0, prev: -1 });
  const [widths, setWidths] = useState([]);
  const layers = useRef([]);

  // measure each spelling (again when fonts load or the size changes) so the width can glide between them
  useLayoutEffect(() => {
    const measure = () => setWidths(layers.current.map((el) => (el ? el.getBoundingClientRect().width : 0)));
    measure();
    document.fonts?.ready.then(measure);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    layers.current.forEach((el) => el && ro?.observe(el));
    return () => ro?.disconnect();
  }, [words]);

  useEffect(() => {
    let t = 0;
    const next = () => {
      t = setTimeout(() => {
        setState((s) => ({ prev: s.active, active: (s.active + 1) % words.length }));
        next();
      }, 6000 + Math.random() * 3000);
    };
    next();
    return () => clearTimeout(t);
  }, [words]);

  const width = widths[active];
  return (
    <span className="flip-word" aria-label={words[0]} role="text" style={width ? { width: Math.ceil(width) + "px" } : undefined}>
      {words.map((w, i) => (
        <span key={w} ref={(el) => { layers.current[i] = el; }} aria-hidden="true" lang={/[ఀ-౿]/.test(w) ? "te" : "en"}
          className={"flip-layer" + (i === active ? " is-on" : i === prev ? " is-out" : "")}>
          {split(w).map((ch, j) => <span key={j} className="flip-ch" style={{ "--j": j }}>{ch}</span>)}
        </span>
      ))}
    </span>
  );
}
