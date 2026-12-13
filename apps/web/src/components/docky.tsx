"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import d from "./docky.module.css";
import { cx } from "./ui/cx";

/**
 * Docky, DealDock's deal assistant (DESIGN.md §3.1): the cut-out rig from
 * dealdock.io (site repo, design-assets/docky), built from the HD art's body
 * and face parts in /public/docky. He speaks only to the creator, in fixed
 * places, and never inside their messages: drafts stay "In your voice".
 *
 * To add a mood, follow the site repo's design-assets/docky/README.md: the
 * geometry below must stay in step with its rig.json.
 */

export const DOCKY_MOODS = ["happy", "laughing", "excited", "curious", "thinking", "focused", "love", "surprised", "wink", "sad", "sleepy", "celebrating", "concerned"] as const;
export type DockyMood = (typeof DOCKY_MOODS)[number];

// Geometry measured from the HD front pose (rig.json), in the 440×510 SVG space.
const EYE = "#15171C", MOUTH = "#1E0904", TONGUE = "#F7562A";
const L = 167.5, R = 275, EY = 211, MX = 222.8, MY = 231;
const P = { eye: [35.5, 52.5], arc: [57.5, 26], open: [64, 47], small: [43, 24], blush: [49, 30] } as const;

function Part({ src, x, y, size, s = 1, flip = false }: { src: string; x: number; y: number; size: readonly [number, number]; s?: number; flip?: boolean }) {
  const [w, h] = [size[0] * s, size[1] * s];
  return <image href={`/docky/face-${src}.webp`} x={x - w / 2} y={y - h / 2} width={w} height={h} transform={flip ? `rotate(180 ${x} ${y})` : undefined} />;
}

const Eyes = ({ s = 1, dx = 0, dy = 0 }: { s?: number; dx?: number; dy?: number }) => (
  <g className={d.blink}>{[L, R].map((x) => <Part key={x} src="eye" x={x + dx} y={EY + dy} size={P.eye} s={s} />)}</g>
);
const Arcs = ({ flip = false }: { flip?: boolean }) => <>{[L, R].map((x) => <Part key={x} src="arc" x={x} y={EY + 2} size={P.arc} s={0.82} flip={flip} />)}</>;
const Blush = () => <g opacity={0.85}>{[L - 16, R + 16].map((x) => <Part key={x} src="blush" x={x} y={EY + 40} size={P.blush} s={0.8} />)}</g>;
const Open = ({ s = 1 }: { s?: number }) => <Part src="mouth-open" x={MX} y={MY + (P.open[1] * s) / 2 - 1} size={P.open} s={s} />;
const Small = () => <Part src="mouth-small" x={MX} y={MY + 14} size={P.small} />;
const O = ({ s = 1 }: { s?: number }) => <><ellipse cx={MX} cy={MY + 18 * s} rx={10 * s} ry={13 * s} fill={MOUTH} /><ellipse cx={MX} cy={MY + 24 * s} rx={6 * s} ry={5 * s} fill={TONGUE} /></>;

const stroke = { fill: "none", stroke: EYE, strokeWidth: 7, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const heart = (x: number) => <path d={`M${x} ${EY + 16} C${x - 30} ${EY - 4} ${x - 14} ${EY - 28} ${x} ${EY - 10} C${x + 14} ${EY - 28} ${x + 30} ${EY - 4} ${x} ${EY + 16}Z`} fill="#F03E3E" />;

const FACES: Record<DockyMood, ReactNode> = {
  happy: <><Eyes /><Open /></>,
  laughing: <><Arcs /><Open s={1.05} /><Blush /></>,
  celebrating: <><Arcs /><Open s={1.15} /><Blush /></>,
  excited: <><g {...stroke}><path d={`M${L - 13} ${EY - 14} L${L + 11} ${EY} L${L - 13} ${EY + 14}`} /><path d={`M${R + 13} ${EY - 14} L${R - 11} ${EY} L${R + 13} ${EY + 14}`} /></g><Open s={1.1} /><Blush /></>,
  curious: <><Eyes s={1.06} /><O /></>,
  surprised: <><Eyes s={1.14} /><O s={1.25} /></>,
  thinking: <><Eyes dx={5} dy={-4} /><path d={`M${R - 18} ${EY - 44} Q${R} ${EY - 56} ${R + 18} ${EY - 46}`} {...stroke} strokeWidth={6} /><path d={`M${MX - 12} ${MY + 20} Q${MX} ${MY + 26} ${MX + 12} ${MY + 20}`} {...stroke} strokeWidth={5} stroke={MOUTH} /></>,
  // wary, for scams and broken connections: level brows and a flat mouth, still friendly
  focused: <><Eyes s={0.94} /><g {...stroke} strokeWidth={6}><path d={`M${L - 16} ${EY - 42} L${L + 14} ${EY - 40}`} /><path d={`M${R + 16} ${EY - 42} L${R - 14} ${EY - 40}`} /></g><path d={`M${MX - 13} ${MY + 22} L${MX + 13} ${MY + 22}`} {...stroke} strokeWidth={5} stroke={MOUTH} /></>,
  love: <>{heart(L)}{heart(R)}<Small /><Blush /></>,
  wink: <><Part src="arc" x={L} y={EY + 2} size={P.arc} s={0.82} /><g className={d.blink}><Part src="eye" x={R} y={EY} size={P.eye} /></g><Small /></>,
  sad: <><g {...stroke} strokeWidth={6}><path d={`M${L - 16} ${EY - 2} Q${L} ${EY + 10} ${L + 16} ${EY - 2}`} /><path d={`M${R - 16} ${EY - 2} Q${R} ${EY + 10} ${R + 16} ${EY - 2}`} /><path d={`M${L - 16} ${EY - 22} L${L + 14} ${EY - 30}`} /><path d={`M${R + 16} ${EY - 22} L${R - 14} ${EY - 30}`} /></g><path d={`M${MX - 14} ${MY + 30} Q${MX} ${MY + 20} ${MX + 14} ${MY + 30}`} {...stroke} strokeWidth={5} stroke={MOUTH} /></>,
  // something of yours is broken (a signed-out account): brows raised at the middle, a small soft mouth.
  // Caring, never cross; he looks toward the problem instead (docs/redesign/2026-12-13-redesign-v2-plan.md §8).
  concerned: <><Eyes s={1.02} /><g {...stroke} strokeWidth={6}><path d={`M${L - 17} ${EY - 38} Q${L - 2} ${EY - 44} ${L + 14} ${EY - 50}`} /><path d={`M${R + 17} ${EY - 38} Q${R + 2} ${EY - 44} ${R - 14} ${EY - 50}`} /></g><path d={`M${MX - 11} ${MY + 25} Q${MX} ${MY + 19} ${MX + 11} ${MY + 25}`} {...stroke} strokeWidth={5} stroke={MOUTH} /></>,
  sleepy: <><Arcs flip /><path d={`M${MX - 10} ${MY + 22} Q${MX} ${MY + 26} ${MX + 10} ${MY + 22}`} {...stroke} strokeWidth={5} stroke={MOUTH} /></>,
};

/** Full body (440×540, room for the shadow) or just the head, for avatars and note marks. */
const VIEW = { full: { box: "0 0 440 540", ratio: 540 / 440 }, head: { box: "-6 26 452 340", ratio: 340 / 452 } } as const;

/**
 * Docky at any width (`size`, in px). Decorative: the words beside him say
 * what he means. Big instances float and breathe; `still` (the default under
 * 72px) only blinks. `look` turns his face toward a point (-1..1, y up);
 * `follow` makes him watch the pointer (onboarding, and Today on desks).
 * Changing `hopKey` makes him hop once (a brief item done).
 */
export function Docky({ mood = "happy", size = 40, variant = "full", wave = false, still, look, follow = false, hopKey, className }: {
  mood?: DockyMood;
  size?: number;
  variant?: "full" | "head";
  wave?: boolean;
  still?: boolean;
  look?: [number, number];
  follow?: boolean;
  hopKey?: number;
  className?: string;
}) {
  const box = useRef<HTMLSpanElement>(null);
  // One hop per change of hopKey, after the first render; CSS ends it, and reduced motion skips it.
  const firstHop = useRef(hopKey);
  useEffect(() => {
    const el = box.current;
    if (!el || hopKey === undefined || hopKey === firstHop.current) return;
    el.removeAttribute("data-hop");
    void el.offsetWidth; // restart the animation when hops come close together
    el.setAttribute("data-hop", "");
    const timer = window.setTimeout(() => el.removeAttribute("data-hop"), 700);
    return () => window.clearTimeout(timer);
  }, [hopKey]);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const lx = look?.[0] ?? 0, ly = look?.[1] ?? 0;
  const isStill = still ?? (size < 72 || variant === "head");

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const set = (x: number, y: number) => { el.style.setProperty("--lx", x.toFixed(3)); el.style.setProperty("--ly", y.toFixed(3)); };
    set(lx, ly);
    if (!follow || matchMedia("(pointer: coarse)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) / (r.width * 1.3);
        const y = -(e.clientY - (r.top + r.height * 0.42)) / (r.height * 1.3);
        set(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { window.removeEventListener("pointermove", move); cancelAnimationFrame(raf); };
  }, [lx, ly, follow]);

  const view = VIEW[variant];
  const showExtra = variant === "full" && size >= 56;
  return (
    <span
      ref={box}
      className={cx(d.docky, className)}
      style={{ width: size, height: Math.round(size * view.ratio) }}
      data-mood={mood}
      data-wave={(wave && variant === "full") || undefined}
      data-still={isStill || undefined}
      aria-hidden="true"
    >
      <svg viewBox={view.box} className={d.svg} focusable="false">
        <defs>
          <radialGradient id={`dg${uid}`}><stop offset="0" stopColor="#FF9A3C" stopOpacity="0.85" /><stop offset="1" stopColor="#FF7A1A" stopOpacity="0" /></radialGradient>
          <radialGradient id={`ds${uid}`}><stop offset="0" stopColor="#7A3510" stopOpacity="0.28" /><stop offset="1" stopColor="#7A3510" stopOpacity="0" /></radialGradient>
        </defs>
        {variant === "full" && <ellipse className={d.shadow} cx="220" cy="508" rx="150" ry="18" fill={`url(#ds${uid})`} />}
        <g className={d.bob}>
          <g className={d.hop}>
            <g className={d.front}>
              <image href="/docky/docky-body.webp" width="440" height="510" />
              <g className={d.glow}>
                <circle cx="24" cy="236" r="34" fill={`url(#dg${uid})`} />
                <circle cx="414" cy="236" r="34" fill={`url(#dg${uid})`} />
              </g>
              <g className={d.face} key={mood}>{FACES[mood]}</g>
            </g>
            {variant === "full" && <image className={d.wave} href="/docky/docky-wave.webp" x="0.2" y="25.5" width="458.5" height="467.5" />}
            {showExtra && (
              <g className={d.extra}>
                {mood === "curious" && <text x="356" y="92" className={d.ask}>?</text>}
                {mood === "thinking" && <g className={d.dots}><rect x="330" y="58" width="78" height="36" rx="18" fill="#fff" /><circle cx="318" cy="104" r="7" fill="#fff" /><circle cx="306" cy="120" r="4" fill="#fff" /><circle cx="350" cy="76" r="5" /><circle cx="369" cy="76" r="5" /><circle cx="388" cy="76" r="5" /></g>}
                {(mood === "excited" || mood === "surprised" || mood === "laughing") && <g stroke="#FF8A1F" strokeWidth="8" strokeLinecap="round"><path d="M344 70 L356 46" /><path d="M368 88 L392 74" /><path d="M374 116 L400 114" /></g>}
                {mood === "celebrating" && <g className={d.confetti}>{([["#3B82F6", 300, 60, -20], ["#FF8A1F", 340, 40, 15], ["#F43F5E", 380, 70, 40], ["#22C55E", 96, 64, -35], ["#A855F7", 60, 110, 20], ["#FF8A1F", 130, 36, 60]] as const).map(([c, x, y, r], i) => <rect key={i} x={x} y={y} width="8" height="20" rx="4" fill={c} transform={`rotate(${r} ${x} ${y})`} />)}</g>}
                {mood === "sleepy" && <text x="350" y="96" className={d.zz}>z<tspan dx="4" dy="-18" fontSize="0.7em">z</tspan></text>}
              </g>
            )}
          </g>
        </g>
      </svg>
    </span>
  );
}

/**
 * A private note from Docky: his head, "Docky · only you see this", then
 * what he noticed. The one container for his words (DESIGN §3.1). `tone`
 * "alert" is for safety notes only (scams, a broken connection).
 */
export function DockyNote({ title, mood = "happy", tone = "neutral", action, onDismiss, children, className, as: Tag = "section", plain = false }: {
  title?: ReactNode;
  mood?: DockyMood;
  tone?: "neutral" | "alert";
  action?: ReactNode;
  onDismiss?: () => void;
  children?: ReactNode;
  className?: string;
  as?: "section" | "div" | "aside";
  /** No card of its own, for notes inside another surface. */
  plain?: boolean;
}) {
  return (
    <Tag className={cx("relative flex gap-3", !plain && "rounded-[20px] p-4", !plain && (tone === "alert" ? "bg-danger-tint" : "bg-surface shadow-card"), className)}>
      <DockyMark mood={mood} tone={tone} />
      <div className="min-w-0 flex-1">
        <p className="text-caption">
          <b className={cx("font-semibold", tone === "alert" ? "text-danger" : "text-docky-ink")}>Docky</b>
          <span className="text-ink-3"> · only you see this</span>
        </p>
        {title && <p className={cx("mt-0.5 text-[15px] font-semibold leading-5", tone === "alert" ? "text-danger" : "text-ink")}>{title}</p>}
        {children && <div className={cx("text-[14px] leading-5 text-ink-2", title ? "mt-1.5" : "mt-0.5")}>{children}</div>}
        {action && <div className="mt-3 flex flex-wrap gap-2">{action}</div>}
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="dd-press dd-hit -mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-[color-mix(in_oklab,var(--dd-ink)_8%,transparent)] focus-visible:outline-2 focus-visible:outline-info">
          <X aria-hidden size={15} />
        </button>
      )}
    </Tag>
  );
}

/** Docky's head in a round tint: his mark beside a note, a row or a heading. */
export function DockyMark({ mood = "happy", tone = "neutral", size = 40, className }: { mood?: DockyMood; tone?: "neutral" | "alert"; size?: number; className?: string }) {
  return (
    <span className={cx("flex shrink-0 items-center justify-center overflow-hidden rounded-full", tone === "alert" ? "bg-surface" : "bg-docky-tint", className)} style={{ width: size, height: size }}>
      <Docky mood={mood} size={Math.round(size * 0.86)} variant="head" />
    </span>
  );
}
