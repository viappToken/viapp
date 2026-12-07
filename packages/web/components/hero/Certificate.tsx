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
const SEAL = { x: 440, y: 442, r: 30 };
const SEAL_ARC = `M${SEAL.x - 22} ${SEAL.y} a22 22 0 1 1 44 0 a22 22 0 1 1 -44 0`;

/** Wraps a personal note into at most 2 clean lines that fit inside the certificate inner frame. */
function wrapCertificateNote(raw: string | null | undefined): string[] {
  const cleaned = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  const quoted = `"${cleaned}"`;
  if (quoted.length <= 64) return [quoted];
  const words = cleaned.split(" ");
  let line1 = '"';
  let line2 = "";
  for (const w of words) {
    if (line2 === "" && (line1 + w).length <= 62) {
      line1 += (line1 === '"' ? "" : " ") + w;
    } else if ((line2 + w).length <= 58) {
      line2 += (line2 === "" ? "" : " ") + w;
    } else {
      line2 = line2.replace(/\s+$/, "") + "…";
      break;
    }
  }
  if (!line2) return [`${line1}"`];
  return [line1, `${line2}"`];
}

/** Builds a valid, dependency-free single-page landscape PDF wrapping a high-res JPEG image. */
function buildSinglePagePdfFromJpeg(jpegBytes: Uint8Array, imgW: number, imgH: number): Blob {
  const enc = new TextEncoder();
  const pageW = WIDTH;
  const pageH = HEIGHT;
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let len = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    len += b.byteLength;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    len += b.byteLength;
  };

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  const startObj = (id: number) => {
    offsets[id] = len;
    pushStr(`${id} 0 obj\n`);
  };

  startObj(1);
  pushStr("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  startObj(2);
  pushStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  startObj(3);
  pushStr(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
  );

  startObj(4);
  pushStr(
    `<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.byteLength} >>\nstream\n`,
  );
  pushBytes(jpegBytes);
  pushStr("\nendstream\nendobj\n");

  const contentStream = `q ${pageW} 0 0 ${pageH} 0 0 cm /Im0 Do Q\n`;
  startObj(5);
  pushStr(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  const xrefOffset = len;
  pushStr("xref\n0 6\n0000000000 65535 f \n");
  for (let i = 1; i <= 5; i += 1) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  return new Blob(chunks as BlobPart[], { type: "application/pdf" });
}

export type SavedCertificateRecord = {
  serial: string;
  holding: string;
  figure: string;
  worth: string | null;
  venueLabel: string;
  claimableLabel: string;
  recipientWallet: string | null;
  svgCid: string;
  metadataCid: string;
  gatewayUrl: string;
  sha256: string;
  savedAt: number;
};

export const SAVED_CERTS_KEY = "viapp:saved-certificates";

export type CertificateProps = {
  figure?: string;
  holding?: string;
  worth?: string | null;
  /** Personal gift note engraved directly onto the maroon-and-gold certificate */
  note?: string | null;
  serial?: string;
  venueLabel?: string;
  fundingLabel?: string;
  claimableDays?: number;
  claimableLabel?: string;
  contractShort?: string;
  txHashShort?: string;
  recipientWallet?: string;
  downloadable?: boolean;
  saveNftEnabled?: boolean;
  onNftSaved?: (record: SavedCertificateRecord) => void;
};

/**
 * The share certificate drawn as one SVG — preserving ViApp's exact maroon paper, #cert-glow
 * radial gradient, #cert-seal-gold gradient, guilloché border, rosettes, and gold foil seal,
 * enhanced with personal note engraving, Days Claimable, SVG + PDF export, and Pinata IPFS NFT save.
 */
export function Certificate({
  figure: given,
  holding,
  worth,
  note,
  serial,
  venueLabel,
  fundingLabel,
  claimableDays,
  claimableLabel,
  contractShort,
  txHashShort,
  recipientWallet,
  downloadable = false,
  saveNftEnabled = false,
  onNftSaved,
}: CertificateProps = {}) {
  const live = useShareFigure(1);
  const figure = given === undefined ? live : ({ state: "ready", text: given } as const);
  const worthLine = worth === undefined ? (figure.state === "ready" ? "WORTH $1.00 TODAY" : null) : worth;
  const resolvedClaimable =
    claimableLabel ?? (typeof claimableDays === "number" ? `CLAIMABLE FOR ${claimableDays} DAYS` : "CLAIMABLE FOR 30 DAYS");
  const noteLines = wrapCertificateNote(note);

  const holdingText = useRef<SVGTextElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const desktop = useMediaQuery("(hover: hover) and (pointer: fine) and (min-width: 1024px)");
  const root = useRef<HTMLDivElement>(null);
  const sheen = useRef<HTMLDivElement>(null);
  const hand = useRef<SVGPathElement>(null);
  const [certHash, setCertHash] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [nftStatus, setNftStatus] = useState<
    | { state: "idle" }
    | { state: "saving" }
    | { state: "saved"; cid: string; gatewayUrl: string }
    | { state: "error"; message: string }
  >({ state: "idle" });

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

  const serializeStandaloneSvg = async (): Promise<{ xml: string; sha256: string } | null> => {
    const el = svgRef.current;
    if (!el) return null;
    const cs = getComputedStyle(document.documentElement);
    const maroon = cs.getPropertyValue("--maroon").trim() || "#4a121b";
    const gold = cs.getPropertyValue("--gold").trim() || "#d4af6a";
    const goldDeep = cs.getPropertyValue("--gold-deep").trim() || "#9a7638";
    const ink = cs.getPropertyValue("--ink").trim() || "#f6efe6";
    const inkMuted = cs.getPropertyValue("--ink-muted").trim() || "#c7b9a6";

    const clone = el.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(WIDTH));
    clone.setAttribute("height", String(HEIGHT));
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
      .cert-seal-text { fill: ${maroon}; font: 600 8px monospace; letter-spacing: 0.08em; }
      .cert-viapp { fill: ${gold}; font-family: Georgia, serif; font-size: 38px; font-weight: 900; letter-spacing: 0.3em; }
      .cert-mono { fill: ${inkMuted}; font-family: monospace; letter-spacing: 0.22em; }
      .cert-mono-gold { fill: ${gold}; font-family: monospace; letter-spacing: 0.16em; font-weight: 700; }
      .cert-note-svg { fill: ${gold}; font-family: Georgia, serif; font-style: italic; font-size: 13px; }
      .cert-mono-10 { font-size: 10px; letter-spacing: 0.12em; }
      .cert-mono-11 { font-size: 11px; }
      .cert-mono-12 { font-size: 12px; }
      .cert-mono-13 { font-size: 13px; }
      .cert-figure { fill: ${ink}; font-family: Georgia, serif; font-size: 54px; font-weight: 900; }
      .cert-hand { fill: none; stroke: ${gold}; stroke-width: 2.3px; stroke-linecap: round; stroke-linejoin: round; }
    `;
    clone.prepend(style);
    clone.querySelectorAll("stop").forEach((stop) => {
      const s = stop.getAttribute("style") ?? "";
      if (s.includes("--gold-deep")) stop.setAttribute("stop-color", goldDeep);
      else if (s.includes("--gold")) stop.setAttribute("stop-color", gold);
    });

    const xml = new XMLSerializer().serializeToString(clone);
    const bytes = new TextEncoder().encode(xml);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const sha256 = Array.from(digest).map((b) => b.toString(16).padStart(2, "0")).join("");
    setCertHash(sha256);
    return { xml, sha256 };
  };

  const exportStandaloneSvg = async () => {
    const out = await serializeStandaloneSvg();
    if (!out) return;
    const blob = new Blob([out.xml], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `viapp-certificate-${serial ?? "gift"}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportStandalonePdf = async () => {
    setPdfBusy(true);
    try {
      const out = await serializeStandaloneSvg();
      if (!out) return;
      const svgBlob = new Blob([out.xml], { type: "image/svg+xml;charset=utf-8" });
      const svgUrl = URL.createObjectURL(svgBlob);

      const img = new Image();
      const loaded = new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Could not render certificate image"));
      });
      img.src = svgUrl;
      await loaded;

      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = WIDTH * scale;
      canvas.height = HEIGHT * scale;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      ctx.fillStyle = "#4a121b";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(svgUrl);

      const jpegBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("PDF encode failed"))),
          "image/jpeg",
          0.95,
        );
      });
      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
      const pdfBlob = buildSinglePagePdfFromJpeg(jpegBytes, canvas.width, canvas.height);
      const pdfUrl = URL.createObjectURL(pdfBlob);
      const a = document.createElement("a");
      a.href = pdfUrl;
      a.download = `viapp-certificate-${serial ?? "gift"}.pdf`;
      a.click();
      URL.revokeObjectURL(pdfUrl);
    } finally {
      setPdfBusy(false);
    }
  };

  const saveCertificateNftToWallet = async () => {
    setNftStatus({ state: "saving" });
    try {
      const out = await serializeStandaloneSvg();
      if (!out) throw new Error("Certificate SVG not ready.");
      const res = await fetch("/api/certificates/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          svgXml: out.xml,
          serial: serial ?? String(Date.now()).slice(-4),
          holding: holding ?? "SHARES OF NVIDIA CORPORATION",
          figure: figure.state === "ready" ? figure.text : "0.0000",
          worth: worthLine,
          venueLabel: venueLabel ?? "BASE MAINNET",
          claimableLabel: resolvedClaimable,
          recipientWallet: recipientWallet ?? null,
          txHash: txHashShort ?? null,
        }),
      });
      const data = (await res.json()) as
        | { ok: true; svgCid: string; metadataCid: string; gatewayUrl: string; sha256: string }
        | { ok: false; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.ok ? "pin_failed" : data.error ?? "pin_failed");
      }

      const record: SavedCertificateRecord = {
        serial: serial ?? String(Date.now()).slice(-4),
        holding: holding ?? "SHARES OF NVIDIA CORPORATION",
        figure: figure.state === "ready" ? figure.text : "0.0000",
        worth: worthLine,
        venueLabel: venueLabel ?? "BASE MAINNET",
        claimableLabel: resolvedClaimable,
        recipientWallet: recipientWallet ?? null,
        svgCid: data.svgCid,
        metadataCid: data.metadataCid,
        gatewayUrl: data.gatewayUrl,
        sha256: data.sha256,
        savedAt: Date.now(),
      };

      try {
        const raw = window.localStorage.getItem(SAVED_CERTS_KEY);
        const existing: SavedCertificateRecord[] = raw ? (JSON.parse(raw) as SavedCertificateRecord[]) : [];
        const deduped = [record, ...existing.filter((item) => item.svgCid !== record.svgCid)].slice(0, 25);
        window.localStorage.setItem(SAVED_CERTS_KEY, JSON.stringify(deduped));
      } catch {
        // Non-fatal if storage blocked
      }

      setNftStatus({ state: "saved", cid: data.metadataCid, gatewayUrl: data.gatewayUrl });
      onNftSaved?.(record);
    } catch (err) {
      setNftStatus({
        state: "error",
        message: err instanceof Error ? err.message : "Could not pin certificate NFT to IPFS.",
      });
    }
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

          <text x={112} y={114} textAnchor="start" className="cert-mono cert-mono-10">
            {serial ? `CERT #${serial} · NFT` : "CERTIFIED SHARE GIFT"}
          </text>
          {venueLabel ? (
            <text x={768} y={114} textAnchor="end" className="cert-mono cert-mono-10">
              {venueLabel.toUpperCase()}
            </text>
          ) : null}

          <path d={V_MARK_PATH} transform="translate(427 93) scale(0.92)" className="cert-vmark" />
          <text x={440 + 5.7} y={150} textAnchor="middle" className="cert-viapp">
            VIAPP
          </text>

          <text x={440} y={178} textAnchor="middle" className="cert-mono cert-mono-12">
            THIS CERTIFIES THAT
          </text>

          <g transform="translate(352 180) scale(0.88)">
            <path d={HAND_PATH} className="cert-hand" ref={hand} />
          </g>

          <text x={440} y={256} textAnchor="middle" className="cert-mono cert-mono-12">
            OWNS
          </text>

          {figure.state === "ready" ? (
            <text x={440} y={310} textAnchor="middle" className="cert-figure">
              {figure.text}
            </text>
          ) : figure.state === "loading" ? (
            <rect x={366} y={268} width={148} height={46} rx={4} className="skeleton-svg" />
          ) : null}

          <text x={440} y={336} textAnchor="middle" className="cert-mono cert-mono-13" ref={holdingText}>
            {holding ?? "SHARES OF NVIDIA CORPORATION"}
          </text>

          {worthLine !== null ? (
            <text x={440} y={356} textAnchor="middle" className="cert-mono cert-mono-11">
              {fundingLabel ? `${worthLine} · ${fundingLabel}` : worthLine}
            </text>
          ) : null}

          <text
            x={440}
            y={374}
            textAnchor="middle"
            className="cert-mono-gold cert-mono-10"
            style={{ fill: "var(--gold, #d4af6a)", letterSpacing: "0.16em", fontWeight: 700 }}
          >
            {resolvedClaimable.toUpperCase()}
          </text>

          {/* Personal Note engraved directly onto the certificate */}
          {noteLines.length > 0 ? (
            <g>
              <text
                x={440}
                y={395}
                textAnchor="middle"
                className="cert-note-svg"
                style={{ fill: "var(--gold, #d4af6a)", fontFamily: 'Georgia, "Times New Roman", serif', fontStyle: "italic", fontSize: 13 }}
              >
                {noteLines[0]}
              </text>
              {noteLines[1] ? (
                <text
                  x={440}
                  y={411}
                  textAnchor="middle"
                  className="cert-note-svg"
                  style={{ fill: "var(--gold, #d4af6a)", fontFamily: 'Georgia, "Times New Roman", serif', fontStyle: "italic", fontSize: 13 }}
                >
                  {noteLines[1]}
                </text>
              ) : null}
            </g>
          ) : null}

          <text x={190} y={438} textAnchor="middle" className="cert-mono cert-mono-10">
            SETTLED VIA STELLAR
          </text>
          <text x={190} y={456} textAnchor="middle" className="cert-mono cert-mono-10">
            {contractShort ?? "CDG2MI...CBD4"}
          </text>
          <text x={690} y={438} textAnchor="middle" className="cert-mono cert-mono-10">
            {txHashShort ? "VERIFIED TX" : "CLAIM WINDOW"}
          </text>
          <text x={690} y={456} textAnchor="middle" className="cert-mono cert-mono-10">
            {txHashShort ?? resolvedClaimable.toUpperCase()}
          </text>

          <circle cx={SEAL.x} cy={SEAL.y} r={SEAL.r} fill="url(#cert-seal-gold)" className="cert-seal" />
          <circle cx={SEAL.x} cy={SEAL.y} r={SEAL.r - 2.5} className="cert-seal-ring" />
          <circle cx={SEAL.x} cy={SEAL.y} r={18} className="cert-seal-ring" />
          <text className="cert-seal-text">
            <textPath href="#cert-seal-arc" textLength={134} lengthAdjust="spacing">
              VIAPP · STELLAR · VERIFIED ·
            </textPath>
          </text>
          <path d={V_MARK_PATH} transform={`translate(${SEAL.x - 12} ${SEAL.y - 7}) scale(0.86)`} className="cert-seal-v" />
        </svg>
        <div className="cert-sheen" ref={sheen} aria-hidden="true" />
      </div>

      {downloadable || saveNftEnabled ? (
        <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: 10 }}>
            {saveNftEnabled ? (
              <button
                type="button"
                disabled={nftStatus.state === "saving"}
                onClick={() => void saveCertificateNftToWallet()}
                style={{
                  padding: "10px 15px",
                  background: "var(--gold, #d4af6a)",
                  color: "#1a0b0e",
                  fontWeight: 700,
                  fontSize: 13,
                  borderRadius: 8,
                  border: "none",
                  cursor: nftStatus.state === "saving" ? "wait" : "pointer",
                }}
              >
                {nftStatus.state === "saving"
                  ? "Pinning NFT to IPFS..."
                  : nftStatus.state === "saved"
                    ? "Saved to Wallet & IPFS"
                    : "Save Certificate NFT (IPFS)"}
              </button>
            ) : null}
            {downloadable ? (
              <>
                <button
                  type="button"
                  onClick={() => void exportStandaloneSvg()}
                  style={{
                    padding: "10px 15px",
                    background: saveNftEnabled ? "transparent" : "var(--gold, #d4af6a)",
                    color: saveNftEnabled ? "var(--gold, #d4af6a)" : "#1a0b0e",
                    fontWeight: 700,
                    fontSize: 13,
                    borderRadius: 8,
                    border: saveNftEnabled ? "1px solid rgba(212, 175, 106, 0.55)" : "none",
                    cursor: "pointer",
                  }}
                >
                  Download SVG
                </button>
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={() => void exportStandalonePdf()}
                  style={{
                    padding: "10px 15px",
                    background: "transparent",
                    color: "var(--gold, #d4af6a)",
                    fontWeight: 700,
                    fontSize: 13,
                    borderRadius: 8,
                    border: "1px solid rgba(212, 175, 106, 0.55)",
                    cursor: pdfBusy ? "wait" : "pointer",
                  }}
                >
                  {pdfBusy ? "Building PDF..." : "Download PDF"}
                </button>
              </>
            ) : null}
          </div>
          {nftStatus.state === "saved" ? (
            <p style={{ fontSize: 12, fontFamily: "monospace", color: "var(--gold, #d4af6a)", margin: 0, textAlign: "center" }}>
              IPFS NFT Metadata pinned ({nftStatus.cid.slice(0, 18)}…) ·{" "}
              <a href={nftStatus.gatewayUrl} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>
                View on IPFS
              </a>
            </p>
          ) : nftStatus.state === "error" ? (
            <p style={{ fontSize: 12, color: "#ff9b9b", margin: 0, textAlign: "center" }}>{nftStatus.message}</p>
          ) : null}
          {certHash ? (
            <span style={{ fontSize: 11, fontFamily: "monospace", opacity: 0.78, textAlign: "center" }}>
              SHA-256: {certHash.slice(0, 20)}…
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
