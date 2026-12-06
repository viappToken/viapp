"use client";

import { useEffect, useRef, useState } from "react";
import { useShareFigure } from "@/lib/stocks";
import { useMediaQuery } from "./useMediaQuery";
import { V_MARK_PATH } from "./VMark";
import "./certificate.css";

const WIDTH = 880;
const HEIGHT = 568;
const SHEEN_ANGLE = 35;
const HOLDING_MAX_WIDTH = 640;

const HAND_PATH =
  "M 18 32 C 8 26 2 36 4 43 C 6 50 16 50 22 38 C 24 34 24 30 22 28 C 21 38 22 46 28 47 C 33 48 38 42 42 40 " +
  "C 48 38 56 10 64 6 C 70 3 72 12 66 24 C 60 38 54 56 52 60 C 50 64 44 62 48 56 C 52 50 62 44 76 44 " +
  "C 79 42 80 34 81 30 C 85 30 89 32 91 36 C 92 40 90 44 96 44 C 100 44 100 36 101 31 C 102 40 102 44 108 45 " +
  "C 112 45 114 38 118 34 C 126 30 124 40 116 40 C 112 40 116 48 124 46 C 128 45 130 36 132 30 " +
  "C 133 38 134 44 137 44 C 140 44 140 36 142 32 C 143 40 144 46 148 46 C 152 46 154 40 158 38 " +
  "C 160 36 152 34 150 40 C 148 47 158 50 162 40 C 164 34 164 20 168 6 C 171 2 174 8 170 20 " +
  "C 167 32 166 44 170 46 C 174 47 180 44 186 38";

const fixed = (value: number) => value.toFixed(1);

type Edge = { vertical: boolean; centre: number; from: number; to: number };

const EDGES: readonly Edge[] = [
  { vertical: false, centre: 58, from: 24, to: 856 },
  { vertical: false, centre: 510, from: 24, to: 856 },
  { vertical: true, centre: 58, from: 24, to: 544 },
  { vertical: true, centre: 822, from: 24, to: 544 },
];

function sineWave(edge: Edge, half: number, amplitude: number, phaseTurns: number): string {
  const at = (along: number, across: number) =>
    edge.vertical ? `${fixed(across)} ${fixed(along)}` : `${fixed(along)} ${fixed(across)}`;
  let position = edge.from - phaseTurns * half * 2;
  let path = `M${at(position, edge.centre)}Q${at(position + half / 2, edge.centre - 2 * amplitude)} ${at(position + half, edge.centre)}`;
  position += half;
  while (position < edge.to + half) {
    position += half;
    path += `T${at(position, edge.centre)}`;
  }
  return path;
}

const BAND_WAVES: readonly string[] = EDGES.flatMap((edge) => [
  ...[0, 1, 2, 3, 4, 5].map((step) => sineWave(edge, 34, 15, step / 6)),
  ...[0, 0.5].map((step) => sineWave(edge, 17, 5, step)),
]);

function rosette(radius: number, depth: number, petals: number, turn: number): string {
  const steps = 72;
  let path = "";
  for (let step = 0; step <= steps; step += 1) {
    const angle = (step / steps) * Math.PI * 2;
    const r = radius + depth * Math.sin(petals * angle + turn);
    path += `${step === 0 ? "M" : "L"}${fixed(r * Math.cos(angle))} ${fixed(r * Math.sin(angle))}`;
  }
  return `${path}Z`;
}

const ROSETTES: readonly string[] = [0, 1, 2, 3, 4].map((index) => rosette(21, 5, 9, (index * Math.PI) / 9 / 2.5));
const CORNERS: readonly (readonly [number, number])[] = [
  [58, 58],
  [822, 58],
  [58, 510],
  [822, 510],
];

const BAND_CLIP = "M30 30H850V538H30Z M86 86H794V482H86Z";
const SEAL = { x: 440, y: 432, r: 34 };
const SEAL_ARC = `M${SEAL.x - 26} ${SEAL.y} a26 26 0 1 1 52 0 a26 26 0 1 1 -52 0`;

export type CertificateProps = {
  figure?: string;
  holding?: string;
  worth?: string | null;
  /** Optional verifiable on-chain proof fields rendered in the exact website maroon-and-gold style */
  serial?: string;
  venueLabel?: string;
  contractShort?: string;
  txHashShort?: string;
  downloadable?: boolean;
};

/**
 * The share certificate drawn as one SVG — preserving ViApp's exact maroon paper, #cert-glow
 * radial gradient, #cert-seal-gold gradient, guilloché border, rosettes, and gold foil seal,
 * optionally enhanced with verifiable on-chain Soroban serial, venue badge, and 1-click SVG export.
 */
export function Certificate({
  figure: given,
  holding,
  worth,
  serial,
  venueLabel,
  contractShort,
  txHashShort,
  downloadable = false,
}: CertificateProps = {}) {
  const live = useShareFigure(1);
  const figure = given === undefined ? live : ({ state: "ready", text: given } as const);
  const worthLine = worth === undefined ? (figure.state === "ready" ? "WORTH $1.00 TODAY" : null) : worth;
  const holdingText = useRef<SVGTextElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const desktop = useMediaQuery("(hover: hover) and (pointer: fine) and (min-width: 1024px)");
  const root = useRef<HTMLDivElement>(null);
  const sheen = useRef<HTMLDivElement>(null);
  const hand = useRef<SVGPathElement>(null);
  const [certHash, setCertHash] = useState<string | null>(null);

  useEffect(() => {
    const path = hand.current;
    if (path) path.style.setProperty("--hand-len", path.getTotalLength().toFixed(1));
  }, []);

  useEffect(() => {
    const text = holdingText.current;
    if (!text || holding === undefined) return;
    const fit = () => {
      text.removeAttribute("textLength");
      text.removeAttribute("lengthAdjust");
      if (text.getComputedTextLength() > HOLDING_MAX_WIDTH) {
        text.setAttribute("textLength", String(HOLDING_MAX_WIDTH));
        text.setAttribute("lengthAdjust", "spacingAndGlyphs");
      }
    };
    fit();
    void document.fonts.ready.then(fit);
  }, [holding]);

  useEffect(() => {
    const element = root.current;
    const band = sheen.current;
    if (!element || !band || !desktop || reduced) return;
    const angle = (SHEEN_ANGLE * Math.PI) / 180;
    let target = -40;
    let current = -40;
    let frame = 0;
    const step = () => {
      current += (target - current) * 0.12;
      band.style.setProperty("--sheen", `${current.toFixed(2)}%`);
      frame = Math.abs(target - current) > 0.05 ? requestAnimationFrame(step) : 0;
    };
    const onMove = (event: PointerEvent) => {
      const box = element.getBoundingClientRect();
      const length = box.width * Math.sin(angle) + box.height * Math.cos(angle);
      const dx = event.clientX - (box.left + box.width / 2);
      const dy = event.clientY - (box.top + box.height / 2);
      target = Math.min(130, Math.max(-30, ((dx * Math.sin(angle) - dy * Math.cos(angle)) / length + 0.5) * 100));
      if (frame === 0) frame = requestAnimationFrame(step);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(frame);
    };
  }, [desktop, reduced]);

  const exportStandaloneSvg = async () => {
    const el = svgRef.current;
    if (!el) return;
    const cs = getComputedStyle(document.documentElement);
    const maroon = cs.getPropertyValue("--maroon").trim() || "#4a121b";
    const gold = cs.getPropertyValue("--gold").trim() || "#d4af6a";
    const goldDeep = cs.getPropertyValue("--gold-deep").trim() || "#9a7638";
    const ink = cs.getPropertyValue("--ink").trim() || "#f6efe6";
    const inkMuted = cs.getPropertyValue("--ink-muted").trim() || "#c7b9a6";

    const clone = el.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
    style.textContent = `
      .cert-paper { fill: ${maroon}; }
      .cert-frame { fill: none; stroke: ${gold}; }
      .cert-frame-outer { stroke-width: 1.5px; }
      .cert-frame-inner { stroke-width: 0.75px; }
      .cert-frame-edge { stroke-width: 0.75px; stroke-opacity: 0.6; }
      .cert-guilloche { fill: none; stroke: ${gold}; stroke-opacity: 0.35; stroke-width: 0.75px; }
      .cert-vmark { fill: none; stroke: ${gold}; stroke-width: 2.2px; stroke-linecap: round; stroke-linejoin: round; }
      .cert-seal-v { fill: none; stroke: ${maroon}; stroke-width: 2.4px; stroke-linecap: round; stroke-linejoin: round; }
      .cert-seal-ring { fill: none; stroke: ${maroon}; stroke-width: 0.75px; stroke-opacity: 0.7; }
      .cert-seal-text { fill: ${maroon}; font: 600 8.5px monospace; letter-spacing: 0.08em; }
      .cert-viapp { fill: ${gold}; font-family: Georgia, serif; font-size: 38px; font-weight: 900; letter-spacing: 0.3em; }
      .cert-mono { fill: ${inkMuted}; font-family: monospace; letter-spacing: 0.22em; }
      .cert-mono-10 { font-size: 10px; letter-spacing: 0.12em; }
      .cert-mono-11 { font-size: 11px; }
      .cert-mono-12 { font-size: 12px; }
      .cert-mono-13 { font-size: 13px; }
      .cert-figure { fill: ${ink}; font-family: Georgia, serif; font-size: 56px; font-weight: 900; }
      .cert-hand { fill: none; stroke: ${gold}; stroke-width: 2.3px; stroke-linecap: round; stroke-linejoin: round; }
    `;
    clone.prepend(style);
    // Resolve CSS vars inside gradients
    clone.querySelectorAll("stop").forEach((stop) => {
      const s = stop.getAttribute("style") ?? "";
      if (s.includes("--gold-deep")) stop.setAttribute("stop-color", goldDeep);
      else if (s.includes("--gold")) stop.setAttribute("stop-color", gold);
    });

    const xml = new XMLSerializer().serializeToString(clone);
    const bytes = new TextEncoder().encode(xml);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const hex = Array.from(digest).map((b) => b.toString(16).padStart(2, "0")).join("");
    setCertHash(hex);

    const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `viapp-certificate-${serial ?? "gift"}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ width: "100%" }}>
      <div className="cert" ref={root}>
        <svg
          ref={svgRef}
          className="cert-svg"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={
            holding === undefined
              ? "A viapp certificate: a friend owns shares of NVIDIA Corporation"
              : `A viapp certificate: a friend owns ${holding}`
          }
        >
          <defs>
            <clipPath id="cert-band-clip">
              <path d={BAND_CLIP} clipRule="evenodd" />
            </clipPath>
            <radialGradient id="cert-glow" cx="50%" cy="45%" r="70%">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0.06" />
              <stop offset="1" stopColor="#000000" stopOpacity="0.28" />
            </radialGradient>
            <linearGradient id="cert-seal-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" style={{ stopColor: "var(--gold)" }} />
              <stop offset="0.6" style={{ stopColor: "var(--gold)" }} />
              <stop offset="1" style={{ stopColor: "var(--gold-deep)" }} />
            </linearGradient>
            <g id="cert-rosette">
              {ROSETTES.map((d, index) => (
                <path key={index} d={d} vectorEffect="non-scaling-stroke" />
              ))}
            </g>
            <path id="cert-seal-arc" d={SEAL_ARC} />
          </defs>

          <rect width={WIDTH} height={HEIGHT} className="cert-paper" />
          <rect width={WIDTH} height={HEIGHT} fill="url(#cert-glow)" />

          <g clipPath="url(#cert-band-clip)" className="cert-guilloche">
            {BAND_WAVES.map((d, index) => (
              <path key={index} d={d} vectorEffect="non-scaling-stroke" />
            ))}
          </g>
          {CORNERS.map(([x, y]) => (
            <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
              <circle r={27} className="cert-paper" />
              <use href="#cert-rosette" className="cert-guilloche" />
            </g>
          ))}

          <rect x={14} y={14} width={WIDTH - 28} height={HEIGHT - 28} className="cert-frame cert-frame-outer" />
          <rect x={24} y={24} width={WIDTH - 48} height={HEIGHT - 48} className="cert-frame cert-frame-inner" />
          <rect x={86} y={86} width={WIDTH - 172} height={HEIGHT - 172} className="cert-frame cert-frame-edge" />

          {serial ? (
            <text x={112} y={116} textAnchor="start" className="cert-mono cert-mono-10">
              CERT #{serial}
            </text>
          ) : null}
          {venueLabel ? (
            <text x={768} y={116} textAnchor="end" className="cert-mono cert-mono-10">
              {venueLabel.toUpperCase()}
            </text>
          ) : null}

          <path d={V_MARK_PATH} transform="translate(427 97) scale(1.0)" className="cert-vmark" />
          <text x={440 + 5.7} y={158} textAnchor="middle" className="cert-viapp">
            VIAPP
          </text>

          <text x={440} y={190} textAnchor="middle" className="cert-mono cert-mono-12">
            THIS CERTIFIES THAT
          </text>

          <g transform="translate(352 195) scale(0.95)">
            <path d={HAND_PATH} className="cert-hand" ref={hand} />
          </g>

          <text x={440} y={278} textAnchor="middle" className="cert-mono cert-mono-12">
            OWNS
          </text>

          {figure.state === "ready" ? (
            <text x={440} y={338} textAnchor="middle" className="cert-figure">
              {figure.text}
            </text>
          ) : figure.state === "loading" ? (
            <rect x={366} y={296} width={148} height={46} rx={4} className="skeleton-svg" />
          ) : null}

          <text x={440} y={366} textAnchor="middle" className="cert-mono cert-mono-13" ref={holdingText}>
            {holding ?? "SHARES OF NVIDIA CORPORATION"}
          </text>

          {worthLine !== null ? (
            <text x={440} y={386} textAnchor="middle" className="cert-mono cert-mono-11">
              {worthLine}
            </text>
          ) : null}

          <text x={190} y={426} textAnchor="middle" className="cert-mono cert-mono-10">
            HELD ON STELLAR
          </text>
          <text x={190} y={444} textAnchor="middle" className="cert-mono cert-mono-10">
            {contractShort ?? "SOROBAN VAULT"}
          </text>
          <text x={690} y={426} textAnchor="middle" className="cert-mono cert-mono-10">
            {txHashShort ? "VERIFIED TX" : "CLAIMED"}
          </text>
          <text x={690} y={444} textAnchor="middle" className="cert-mono cert-mono-10">
            {txHashShort ?? "WITH ONE LINK"}
          </text>

          <circle cx={SEAL.x} cy={SEAL.y} r={SEAL.r} fill="url(#cert-seal-gold)" className="cert-seal" />
          <circle cx={SEAL.x} cy={SEAL.y} r={SEAL.r - 2.5} className="cert-seal-ring" />
          <circle cx={SEAL.x} cy={SEAL.y} r={21} className="cert-seal-ring" />
          <text className="cert-seal-text">
            <textPath href="#cert-seal-arc" textLength={158} lengthAdjust="spacing">
              VIAPP · VIAPP · VIAPP · VIAPP ·
            </textPath>
          </text>
          <path d={V_MARK_PATH} transform={`translate(${SEAL.x - 14} ${SEAL.y - 9}) scale(1.0)`} className="cert-seal-v" />
        </svg>
        <div className="cert-sheen" ref={sheen} aria-hidden="true" />
      </div>

      {downloadable ? (
        <div style={{ marginTop: 14, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
          <button
            type="button"
            onClick={() => void exportStandaloneSvg()}
            style={{
              padding: "9px 16px",
              background: "var(--gold, #d4af6a)",
              color: "#1a0b0e",
              fontWeight: 700,
              fontSize: 13,
              borderRadius: 6,
              border: "none",
              cursor: "pointer",
            }}
          >
            Download Certified Share SVG
          </button>
          {certHash ? (
            <span style={{ fontSize: 11, fontFamily: "monospace", opacity: 0.8 }}>
              SHA-256: {certHash.slice(0, 18)}…
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
