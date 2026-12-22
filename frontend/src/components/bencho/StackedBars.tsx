// Adapted from Bencho (https://bencho.dev), MIT. See THIRD_PARTY_NOTICES.md.
import type { PlotBar } from "../../utils/benchoWorkload";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";

/* ══ Stacked bars ═════════════════════════════════════════
   An alert-volume card: a stack of four sources for every day (or
   week), and under the baseline the few that were escalated.

   ── RUN ALONG IT ────────────────────────────────────────
   The column under the pointer gets a ring round its whole stack,
   the rest step back (their colour mixed toward the slab, never
   faded), and one tooltip glides beside it on a spring with the
   date, the total and what made it up.

   ── DAY / WEEK ──────────────────────────────────────────
   Swaps the dataset; every segment eases to its new height and
   offset a beat after its left neighbour. The same transition
   grows the bars out of the baseline the first time the card is
   seen. */

const W = 300;
const PAD = 16;
const SEG_GAP = 2;
const LIFT = 2; // air between the baseline and the bars either side of it
const TIP_W = 132;
const SPRING = { type: "spring" as const, stiffness: 380, damping: 34 };

const CATS = ["Назначено", "В работе", "Выполнено", "Другие"] as const;
type Mode = "Day" | "Week";


const fmt = (v: number) => Math.round(v).toLocaleString("ru-RU");
const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);

export function StackedBars({
  compact = false,
  daily, weekly,
  onSelect,
  colour = "Colour",
  gap = 6,
}: {
  daily: PlotBar[];
  compact?: boolean;
  weekly: PlotBar[];
  onSelect: (bar: PlotBar) => void;
  colour?: "Mono" | "Colour";
  gap?: number;
}) {
  const CH = compact ? 40 : 104; // room above the baseline
  const BH = compact ? 8 : 22; // room below it for overdue bars
  const reduced = useReducedMotion();
  const [mode, setMode] = useState<Mode>("Day");
  const [at, setAt] = useState<number | null>(null);
  const [seen, setSeen] = useState(false);
  const root = useRef<HTMLDivElement | null>(null);
  const plot = useRef<HTMLDivElement | null>(null);
  const [plotWidth, setPlotWidth] = useState(W - PAD * 2);
  const CW = plotWidth; // Match geometry to the actual width on narrow screens.
  useEffect(() => {
    const el = plot.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setPlotWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  /* grow in once, the first time the card is on screen */
  useEffect(() => {
    const el = root.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setSeen(true); io.disconnect(); }
    }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);

  const data = mode === "Day" ? daily : weekly;
  const n = data.length;
  const currentIndex = data.findIndex(bar => bar.current);

  /* geometry: the gap gives way before a bar gets thinner than 3px,
     so 30 bars at the widest gap still draw */
  const g = Math.max(1, Math.min(gap, (CW - 3 * n) / (n - 1)));
  const bw = (CW - g * (n - 1)) / n;
  const r = Math.min(2.5, bw / 2);
  const totals = data.map((b) => sum(b.vals));
  const maxT = Math.max(1, ...totals);
  const maxE = Math.max(1, ...data.map((b) => b.esc));
  const scale = (CH - LIFT - 2 - SEG_GAP * (CATS.length - 1)) / maxT;
  const layout = data.map((b) => {
    let y = 0;
    const segs = b.vals.map((v) => {
      const h = v ? Math.max(2, v * scale) : 0;
      const s = { bottom: y, h };
      y += h ? h + SEG_GAP : 0;
      return s;
    });
    return { segs, top: Math.max(0, y - SEG_GAP), esc: b.esc ? Math.max(3, (b.esc / maxE) * (BH - LIFT - 2)) : 0 };
  });

  /* the headline pops in on a change, Price flow's way: every
     character is keyed by a generation, so a new total is new
     elements and each plays one short entrance, left to right.
     The first paint does not play it; only a change does. */
  const total = sum(totals);
  const [gen, setGen] = useState(0);
  const last = useRef(total);
  useEffect(() => {
    if (last.current === total) return;
    last.current = total;
    setGen((g) => g + 1);
  }, [total]);

  /* ring and tooltip: placed at once when they appear, glide after */
  const ringX = useMotionValue(0);
  const ringY = useMotionValue(0);
  const ringH = useMotionValue(0);
  const tipX = useMotionValue(0);
  const was = useRef<number | null>(null);
  useEffect(() => {
    if (at === null || at >= n) { was.current = null; return; }
    const L = layout[at];
    const left = at * (bw + g);
    const x = left - 3;
    const up = seen ? L.top : 0;
    const down = seen ? L.esc : 0;
    const y = CH - LIFT - up - 3;
    const h = up + LIFT + 1 + LIFT + down + 6;
    /* beside the column: right while it fits there, else left */
    const right = left + bw + 8;
    const tx = right + TIP_W <= CW || left - 8 - TIP_W < 0
      ? Math.min(CW - TIP_W, right)
      : left - 8 - TIP_W;
    const go = (mv: typeof ringX, v: number) => {
      if (was.current === null || reduced) mv.set(v);
      else animate(mv, v, SPRING);
    };
    go(ringX, x); go(ringY, y); go(ringH, h); go(tipX, tx);
    was.current = at;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, n, bw, g, mode, seen, daily, weekly, reduced]);

  const pick = (e: React.PointerEvent) => {
    const b = plot.current?.getBoundingClientRect();
    if (!b || b.width === 0) return;
    const i = Math.floor((e.clientX - b.left + g / 2) / (bw + g));
    setAt(Math.max(0, Math.min(n - 1, i)));
  };

  const cur = at !== null && at < n ? data[at] : null;
  const top2 = cur
    ? cur.vals.map((v, k) => ({ v, k })).sort((a, b) => b.v - a.v).slice(0, 4)
    : [];

  return (
    <div
      ref={root}
      className="stb"
      data-colour={colour === "Colour" ? "on" : "off"}
      data-scrub={cur ? "" : undefined}
      style={{ width: W, "--stb-r": `${r}px`, "--stb-rr": `${r + 3}px`, "--stb-hit-gap": `${g / 2}px` } as CSSProperties}
    >
      <div className="stb-head">
        <div className="stb-titles">
          <div className="stb-title">Задачи по срокам</div>
          <div className="stb-sub">Включая ближайшие {n - currentIndex - 1} {mode === "Day" ? "дней" : "недель"}</div>
        </div>
        <div className="stb-seg-ctl" data-mode={mode} role="tablist">
          <span className="stb-thumb" aria-hidden />
          {(["Day", "Week"] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              data-on={mode === m || undefined}
              className="stb-tab"
              onClick={() => { setMode(m); }}
            >
              {m === 'Day' ? 'Дни' : 'Недели'}
            </button>
          ))}
        </div>
      </div>

      <div className="stb-figure">
        <span className="stb-num" aria-label={fmt(total)}>
          {fmt(total).split("").map((ch, i) => (
            <span key={`${gen}-${i}`} className="stb-digit" data-pop={gen > 0 || undefined} style={{ ["--i" as string]: i } as CSSProperties} aria-hidden>
              {ch}
            </span>
          ))}
        </span>
        <span className="stb-unit">задач со сроком</span>
      </div>

      <div
        ref={plot}
        className="stb-plot"
        style={{ height: CH + 1 + BH }}
        onPointerDown={pick}
        onPointerMove={pick}
        onPointerUp={(e) => {
          if (e.pointerType !== "mouse") setAt(null);
        }}
        onPointerCancel={() => setAt(null)}
        onPointerLeave={() => setAt(null)}
      >
        <span className="stb-base" style={{ top: CH }} />
        {data.map((bar, i) => (
          <button
            key={bar.startDate}
            type="button"
            disabled={!totals[i]}
            aria-haspopup="dialog"
            aria-label={`Задачи за ${bar.label}: ${CATS.map((cat, k) => `${cat} ${bar.vals[k]}`).join(', ')}, просрочено ${bar.esc}`}
            onClick={() => { setAt(null); onSelect(bar); }}
            onFocus={() => setAt(i)}
            onBlur={() => setAt(null)}
            className="stb-col"
            data-on={at === i || undefined}
            style={{ left: i * (bw + g), width: bw, ["--i" as string]: i } as CSSProperties}
          >
            {layout[i].segs.map((s, k) => (
              <span
                key={k}
                className="stb-bar"
                style={{
                  ["--c" as string]: `var(--stb-c${k + 1})`,
                  bottom: BH + 1 + LIFT + (seen ? s.bottom : 0),
                  height: seen ? s.h : 0,
                } as CSSProperties}
              />
            ))}
            <span
              className="stb-esc"
              style={{ top: CH + 1 + LIFT, height: seen ? layout[i].esc : 0 }}
            />
          </button>
        ))}

        <motion.span
          className="stb-ring"
          aria-hidden
          style={{ x: ringX, y: ringY, height: ringH, width: bw + 6 }}
        />

        <motion.div className="stb-tip" style={{ x: tipX, width: TIP_W }} aria-hidden={!cur}>
          {cur && (
            <>
              <div className="stb-tip-head">
                <span>{cur.label}</span>
                <b>{fmt(totals[at!])}</b>
              </div>
              {top2.map(({ v, k }) => (
                <div className="stb-tip-row" key={CATS[k]}>
                  <i style={{ ["--c" as string]: `var(--stb-c${k + 1})` } as CSSProperties} />
                  <span>{CATS[k]}</span>
                  <b>{fmt(v)}</b>
                </div>
              ))}
              <div className="stb-tip-row" data-esc="">
                <i />
                <span>Просрочено</span>
                <b>{cur.esc}</b>
              </div>
            </>
          )}
        </motion.div>
      </div>

      <div className="stb-axis">
        <span>{data[0].start}</span>
        <span className="stb-axis-current" style={{ left: currentIndex * (bw + g) + bw / 2 }}>Сегодня</span>
        <span>{data[n - 1].end}</span>
      </div>
    </div>
  );
}
