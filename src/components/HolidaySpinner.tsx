"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SuggestionsPot from "./SuggestionsPot";

type Phrase = {
  /** The catch phrase, word for word. */
  text: string;
  /** How the phrase wraps on its slice of the wheel. */
  lines: string[];
  /** Font size on the wheel (SVG units). */
  size: number;
  /** The mystery slice: reveals a random approved suggestion. */
  mystery?: boolean;
  /** Slice colours, overriding the palette. */
  fill?: string;
  ink?: string;
};

const BASE_PHRASES: Phrase[] = [
  { text: "That\u2019s a 2027 problem", lines: ["That\u2019s a", "2027 problem"], size: 8.4 },
  {
    text: "Someone else is working over Christmas, right?",
    lines: ["Someone else is", "working over", "Christmas, right?"],
    size: 6.4,
  },
  {
    text: "Not today - I\u2019ve started my holiday early.",
    lines: ["Not today -", "I\u2019ve started my", "holiday early."],
    size: 6.6,
  },
  {
    text: "We can circle back on that in 2027, remind me then.",
    lines: ["We can circle back", "on that in 2027,", "remind me then."],
    size: 5.9,
  },
  { text: "Sounds like a you problem?", lines: ["Sounds like", "a you problem?"], size: 7.6 },
  {
    text: "I\u2019m putting my out of office on, can you mail that in 5?",
    lines: ["I\u2019m putting my", "out of office on,", "can you mail", "that in 5?"],
    size: 6,
  },
  {
    text: "Sorry, I work at Nottingham University - is March OK?",
    lines: ["Sorry, I work at", "Nottingham", "University -", "is March OK?"],
    size: 6.2,
  },
];

// Site palette plus two festive accents.
const SEGMENTS = [
  { fill: "#002b7f", ink: "#ffffff" }, // navy
  { fill: "#c8102e", ink: "#ffffff" }, // holly red
  { fill: "#00c2cb", ink: "#002b7f" }, // teal
  { fill: "#fdf6c7", ink: "#002b7f" }, // cream
  { fill: "#1f6f4a", ink: "#ffffff" }, // pine
  { fill: "#d39f9f", ink: "#002b7f" }, // rose
  { fill: "#f2b134", ink: "#002b7f" }, // gold
];

const MYSTERY: Phrase = {
  text: "Mystery gift",
  lines: ["\uD83C\uDF81 Mystery", "gift"],
  size: 8,
  mystery: true,
  fill: "#ffffff",
  ink: "#c8102e",
};

const SUGGESTIONS_ENDPOINT = (process.env.NEXT_PUBLIC_SUGGESTIONS_ENDPOINT || "").replace(/\/$/, "");
const SPIN_MS = 3800;

function polar(r: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  return { x: r * Math.sin(a), y: -r * Math.cos(a) };
}

function slicePath(i: number, seg: number, r = 96) {
  const s = polar(r, i * seg);
  const e = polar(r, (i + 1) * seg);
  return `M0 0 L${s.x.toFixed(3)} ${s.y.toFixed(3)} A${r} ${r} 0 0 1 ${e.x.toFixed(3)} ${e.y.toFixed(3)} Z`;
}

// Deterministic pseudo-random so server and client render the same snow.
function seeded(n: number) {
  const x = Math.sin(n * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

const CONFETTI_COLORS = ["#00c2cb", "#c8102e", "#fdf6c7", "#1f6f4a", "#d39f9f", "#ffffff"];

export default function HolidaySpinner() {
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ text: string; mystery: boolean } | null>(null);
  const [community, setCommunity] = useState<string[]>([]);

  // Approved suggestions from the pot. The mystery slice only appears once there are some.
  useEffect(() => {
    if (!SUGGESTIONS_ENDPOINT) return;
    let cancelled = false;
    fetch(`${SUGGESTIONS_ENDPOINT}/phrases`)
      .then((r) => (r.ok ? r.json() : { phrases: [] }))
      .then((d: { phrases?: { text: string }[] }) => {
        if (!cancelled) setCommunity((d.phrases || []).map((p) => p.text));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const PHRASES = useMemo(() => (community.length ? [...BASE_PHRASES, MYSTERY] : BASE_PHRASES), [community]);
  const SEG = 360 / PHRASES.length;
  const [burst, setBurst] = useState(0);
  const [copied, setCopied] = useState(false);
  const [spins, setSpins] = useState(0);
  const lastIndex = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const spin = useCallback(() => {
    if (spinning) return;

    // Avoid landing on the same phrase twice in a row.
    let idx = Math.floor(Math.random() * PHRASES.length);
    if (idx === lastIndex.current) idx = (idx + 1 + Math.floor(Math.random() * (PHRASES.length - 1))) % PHRASES.length;
    lastIndex.current = idx;

    const centre = (idx + 0.5) * SEG;
    const jitter = (Math.random() - 0.5) * SEG * 0.6;
    const target = (((360 - centre + jitter) % 360) + 360) % 360;
    const current = ((rotation % 360) + 360) % 360;
    const delta = ((target - current) + 360) % 360;
    const fullTurns = 5 + Math.floor(Math.random() * 3);

    setResult(null);
    setCopied(false);
    setSpinning(true);
    setRotation(rotation + fullTurns * 360 + delta);

    timer.current = setTimeout(() => {
      setSpinning(false);
      const landed = PHRASES[idx];
      setResult(
        landed.mystery
          ? { text: community[Math.floor(Math.random() * community.length)], mystery: true }
          : { text: landed.text, mystery: false },
      );
      setBurst((b) => b + 1);
      setSpins((s) => s + 1);
    }, SPIN_MS);
  }, [rotation, spinning, PHRASES, SEG, community]);

  const copy = useCallback(async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }, [result]);

  const snow = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => ({
        left: seeded(i + 1) * 100,
        size: 3 + seeded(i + 101) * 5,
        duration: 8 + seeded(i + 201) * 10,
        delay: -seeded(i + 301) * 18,
        drift: (seeded(i + 401) - 0.5) * 60,
        opacity: 0.35 + seeded(i + 501) * 0.55,
      })),
    [],
  );

  const confetti = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => {
        const angle = seeded(i + burst * 37 + 1) * Math.PI * 2;
        const dist = 120 + seeded(i + burst * 37 + 61) * 160;
        return {
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist - 60,
          rot: seeded(i + burst * 37 + 121) * 720 - 360,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          delay: seeded(i + burst * 37 + 181) * 0.12,
        };
      }),
    [burst],
  );

  // Fairy lights along the top of the stage.
  const bulbs = useMemo(() => Array.from({ length: 22 }, (_, i) => i), []);

  return (
    <section className="holiday-stage relative overflow-hidden bg-navy text-white">
      {/* Snowfall */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {snow.map((f, i) => (
          <span
            key={i}
            className="snowflake"
            style={
              {
                left: `${f.left}%`,
                width: `${f.size}px`,
                height: `${f.size}px`,
                opacity: f.opacity,
                animationDuration: `${f.duration}s`,
                animationDelay: `${f.delay}s`,
                "--drift": `${f.drift}px`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Fairy lights */}
      <div aria-hidden="true" className="fairy-lights">
        {bulbs.map((i) => (
          <span key={i} className="bulb" style={{ animationDelay: `${(i % 4) * 0.35}s` }} data-c={i % 4} />
        ))}
      </div>

      <div className="relative mx-auto flex max-w-5xl flex-col items-center px-6 pb-20 pt-16 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-teal">Out of office generator</p>
        <h1 className="mt-3 text-4xl font-bold leading-tight sm:text-5xl">
          The Holiday Deflector
        </h1>
        <p className="mt-3 max-w-xl text-white/75">
          Someone just asked you for &ldquo;one quick thing&rdquo; before the break? Spin the wheel and let festive
          fate pick your reply.
        </p>

        <div className="mt-10 grid w-full items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {/* Wheel */}
          <div className="relative mx-auto w-full max-w-[420px]">
            {/* Pointer */}
            <div
              aria-hidden="true"
              className={`absolute left-1/2 top-[-14px] z-20 -translate-x-1/2 ${spinning ? "pointer-tick" : ""}`}
            >
              <svg width="44" height="54" viewBox="0 0 44 54">
                <path d="M22 52 L4 14 A18 18 0 1 1 40 14 Z" fill="#fdf6c7" stroke="#002b7f" strokeWidth="3" />
                <circle cx="22" cy="17" r="6" fill="#c8102e" />
              </svg>
            </div>

            <div className="wheel-rim rounded-full p-3">
              <svg
                viewBox="-100 -100 200 200"
                className="block h-auto w-full"
                style={{
                  transform: `rotate(${rotation}deg)`,
                  transition: `transform ${SPIN_MS}ms cubic-bezier(0.15, 0.75, 0.2, 1.03)`,
                }}
                role="img"
                aria-label="Catch phrase wheel"
              >
                {PHRASES.map((p, i) => {
                  const pal = SEGMENTS[i % SEGMENTS.length];
                  const c = { fill: p.fill ?? pal.fill, ink: p.ink ?? pal.ink };
                  const mid = (i + 0.5) * SEG;
                  return (
                    <g key={p.text}>
                      <path d={slicePath(i, SEG)} fill={c.fill} stroke="#ffffff" strokeOpacity="0.35" strokeWidth="0.6" />
                      <g transform={`rotate(${mid - 90})`}>
                        <text
                          textAnchor="end"
                          fill={c.ink}
                          fontSize={p.size}
                          fontWeight="800"
                          letterSpacing="0.1"
                        >
                          {p.lines.map((line, li) => (
                            <tspan
                              key={li}
                              x="89"
                              y={(li - (p.lines.length - 1) / 2) * p.size * 1.15}
                              dominantBaseline="central"
                            >
                              {line}
                            </tspan>
                          ))}
                        </text>
                      </g>
                    </g>
                  );
                })}
                {/* Rim studs */}
                {PHRASES.map((_, i) => {
                  const pt = polar(97, i * SEG);
                  return <circle key={i} cx={pt.x} cy={pt.y} r="1.6" fill="#fdf6c7" />;
                })}
              </svg>
            </div>

            {/* Hub / spin button */}
            <button
              type="button"
              onClick={spin}
              disabled={spinning}
              className="hub-button absolute left-1/2 top-1/2 z-10 flex aspect-square w-[23%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full bg-cream text-navy shadow-xl ring-4 ring-navy transition-transform hover:scale-105 disabled:cursor-wait disabled:hover:scale-100"
              aria-label="Spin the wheel"
            >
              <span className="text-xl leading-none sm:text-2xl" aria-hidden="true">
                🎄
              </span>
              <span className="mt-0.5 text-xs font-extrabold sm:text-sm uppercase tracking-wider">
                {spinning ? "…" : "Spin"}
              </span>
            </button>
          </div>

          {/* Result card */}
          <div className="relative mx-auto w-full max-w-md">
            {result && (
              <div aria-hidden="true" key={burst} className="pointer-events-none absolute left-1/2 top-1/2">
                {confetti.map((c, i) => (
                  <span
                    key={i}
                    className="confetti"
                    style={
                      {
                        background: c.color,
                        animationDelay: `${c.delay}s`,
                        "--dx": `${c.dx}px`,
                        "--dy": `${c.dy}px`,
                        "--rot": `${c.rot}deg`,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
            )}

            <div
              className="gift-card relative rounded-2xl bg-white p-8 text-left text-navy shadow-2xl"
              aria-live="polite"
            >
              <div aria-hidden="true" className="ribbon-v" />
              <div aria-hidden="true" className="ribbon-h" />
              <div className="relative pr-8">
                {result ? (
                  <div key={burst} className="reveal">
                    <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#c8102e]">
                      {result.mystery ? "Mystery gift from the suggestions pot" : "Your official reply"}
                    </p>
                    <span aria-hidden="true" className="sass-stamp">Deflected</span>
                    <blockquote className="mt-4 text-2xl font-bold leading-snug sm:text-3xl">
                      {result.text}
                    </blockquote>
                    <div className="mt-6 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={copy}
                        className="rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal hover:text-navy"
                      >
                        {copied ? "Copied! ✓" : "Copy to clipboard"}
                      </button>
                      <button
                        type="button"
                        onClick={spin}
                        className="rounded-full border-2 border-navy px-5 py-2 text-sm font-semibold text-navy transition-colors hover:border-teal hover:text-teal"
                      >
                        Spin again
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#c8102e]">
                      {spinning ? "Consulting the elves…" : "Awaiting your request"}
                    </p>
                    <p className="mt-4 text-2xl font-bold leading-snug text-navy/40 sm:text-3xl">
                      {spinning ? "Drafting the perfect deflection…" : "Hit spin to unwrap your reply."}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <p className="mt-4 text-sm text-white/60">
              {spins === 0
                ? "No requests deflected yet."
                : `${spins} request${spins === 1 ? "" : "s"} deflected this session. Productivity: festive.`}
            </p>
          </div>
        </div>
        <SuggestionsPot endpoint={SUGGESTIONS_ENDPOINT} />
      </div>
    </section>
  );
}
