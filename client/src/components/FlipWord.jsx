import { useEffect, useState } from "react";

/* A word that every 6–9 s is erased letter by letter and typed again in another language ("Telugu" ⇄ "తెలుగు").
   Telugu is typed in whole syllables (తె·లు·గు). Screen readers always get the first word. */
const split = (w) => (typeof Intl !== "undefined" && Intl.Segmenter
  ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(w)].map((s) => s.segment)
  : Array.from(w));
const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function FlipWord({ words }) {
  const [text, setText] = useState(words[0]);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    let index = 0, t = 0;
    const wait = (ms, fn) => { t = setTimeout(fn, ms); };
    const cycle = () => wait(6000 + Math.random() * 3000, () => {
      const from = split(words[index]);
      index = (index + 1) % words.length;
      const to = split(words[index]);
      if (reduced()) { setText(to.join("")); return cycle(); }
      setTyping(true);
      let n = from.length;
      const erase = () => {
        n -= 1;
        setText(from.slice(0, n).join(""));
        if (n > 0) wait(70, erase);
        else wait(320, type);
      };
      const type = () => {
        n += 1;
        setText(to.slice(0, n).join(""));
        if (n < to.length) wait(110 + Math.random() * 70, type);
        else wait(900, () => { setTyping(false); cycle(); });
      };
      wait(250, erase);
    });
    cycle();
    return () => clearTimeout(t);
  }, [words]);

  return (
    <span className="flip-word" aria-label={words[0]} role="text">
      <span aria-hidden="true" data-script={/[ఀ-౿]/.test(text) ? "te" : undefined}>{text}</span>
      <span className={"caret" + (typing ? " is-on" : "")} aria-hidden="true" />
    </span>
  );
}
