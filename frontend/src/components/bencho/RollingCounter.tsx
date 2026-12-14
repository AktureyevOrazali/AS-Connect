import { motion, useReducedMotion } from 'framer-motion';

// Adapted from Bencho Rolling counter, MIT. See THIRD_PARTY_NOTICES.md.
/* Every digit is a strip of 0–9 behind a window. Places are counted
   from the right so a new leading digit never shifts the existing wheels.
   Portal metrics are read-only: only server data can change their value. */
export function RollingCounter({ value }: { value: number }) {
  const reduced = useReducedMotion();
  const text = value.toLocaleString('ru-RU');
  return <span className="bencho-counter" aria-label={text}>
    <span className="bencho-sr">{text}</span>
    <span className="bencho-counter-wheels" aria-hidden="true">{[...text].map((char, index) => /[0-9]/.test(char) ?
      <span className="bencho-counter-window" key={text.length - index}><motion.span className="bencho-counter-strip" initial={false} animate={{ y: `${-Number(char) * 1.2}em` }} transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 140, damping: 22, delay: (text.length - index - 1) * .025 }}>{Array.from({ length: 10 }, (_, digit) => <span key={digit}>{digit}</span>)}</motion.span></span> : <span key={text.length - index}>{char}</span>)}</span>
  </span>;
}
