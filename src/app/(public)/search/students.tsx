import type { CSSProperties } from "react";

const SKIN = ["#e3ad7f", "#d39a6a", "#c98d5e", "#e8b98e", "#d8a273", "#c48757"], HAIR = "#1c1a22", WHITE = "#f8fafc", GOWN = "#0f766e";
type Look = "bob" | "short" | "long" | "cap" | "cap-long" | "bun";
const PEOPLE: { x: number; look: Look; shirt: string; krama?: string }[] = [
  { x: 60, look: "long", shirt: WHITE }, { x: 164, look: "short", shirt: WHITE, krama: "red" }, { x: 268, look: "cap-long", shirt: GOWN },
  { x: 372, look: "cap", shirt: GOWN }, { x: 476, look: "bob", shirt: WHITE, krama: "blue" }, { x: 580, look: "bun", shirt: WHITE },
];

function Back({ look }: { look: Look }) {
  if (look === "long" || look === "cap-long") return <path d="M-35 -4C-38 -46 38 -46 35 -4L39 52C20 60 -20 60 -39 52Z" fill={HAIR} />;
  if (look === "bob") return <path d="M-36 -2C-40 -48 40 -48 36 -2L37 26C28 32 -28 32 -37 26Z" fill={HAIR} />;
  return look === "bun" ? <circle cx="0" cy="-42" r="13" fill={HAIR} /> : null;
}

function Front({ look }: { look: Look }) {
  if (look === "cap" || look === "cap-long") return (
    <g>
      <path d="M-31 -2C-34 -38 34 -38 31 -2C28 -12 24 -18 0 -19C-24 -18 -28 -12 -31 -2Z" fill={HAIR} />
      <path d="M-27 -36V-19C-14 -25 14 -25 27 -19V-36Z" fill="#0b1f4d" /><path d="M0 -56 52 -39 0 -23 -52 -39Z" fill="#234a99" stroke="#5b82d6" strokeWidth="1.5" />
      <path d="M0 -39 41 -35V-12" fill="none" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" /><path d="M38 -13h6l1.5 11h-9Z" fill="#fbbf24" />
    </g>
  );
  if (look === "short") return <path d="M-31 -2C-40 -44 -8 -46 4 -40C30 -44 38 -22 31 -2C28 -12 24 -18 16 -21C0 -14 -18 -16 -25 -19C-28 -14 -30 -8 -31 -2Z" fill={HAIR} />;
  if (look === "bob") return <path d="M-32 4C-36 -42 36 -42 32 4C30 -10 24 -14 14 -15H-18C-26 -14 -30 -8 -32 4Z" fill={HAIR} />;
  return <path d="M-32 0C-36 -44 36 -44 32 0C28 -14 16 -24 -4 -26C-12 -18 -26 -12 -32 0Z" fill={HAIR} />;
}

/** Decoration: students whose eyes follow the pointer, who jump when an answer arrives and tilt their heads at a strange question. */
export function Students({ cheer, puzzled, className }: { cheer?: boolean; puzzled?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 640 170" aria-hidden className={`${cheer ? "cheer " : puzzled ? "puzzled " : ""}${className ?? ""}`}>
      <defs>
        {[["red", "#dc2626"], ["blue", "#2563eb"]].map(([id, color]) => (
          <pattern key={id} id={`krama-${id}`} width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#fff" /><path d="M0 0H5V10H0Z" fill={color} fillOpacity="0.55" /><path d="M0 0H10V5H0Z" fill={color} fillOpacity="0.55" /></pattern>
        ))}
      </defs>
      {PEOPLE.map(({ x, look, shirt, krama }, i) => (
        <g key={x} transform={`translate(${x} 82)`}>
          <g className="student" style={{ animationDelay: `${i * 90}ms` }}>
            {/* An invisible box keeps the pointer on the student while they jump. */}
            <rect x="-48" y="-60" width="96" height="150" fill="transparent" />
            <g className="student-body" style={{ animationDelay: `${i * 70}ms` }}>
              <Back look={look} />
              {/* Runs below the picture, so a jump never shows a gap. */}
              <path d="M-48 130V100C-48 60 -30 46 0 46S48 60 48 100V130Z" fill={shirt} />
              <path d="M-10 26H10V48C6 56 -6 56 -10 48Z" fill={SKIN[i]} />
              {shirt === WHITE ? <path d="M-16 46 0 60 16 46 22 54 4 70 0 64 -4 70 -22 54Z" fill="#d3dce9" /> : <path d="M-18 47 0 78 18 47 26 50 5 110H-5L-26 50Z" fill="#fbbf24" />}
              {krama && <path d="M-26 44C-12 56 12 56 26 44L30 54C22 62 16 64 12 65L16 110H-2L2 66C-12 66 -24 62 -30 54Z" fill={`url(#krama-${krama})`} />}
              <circle cx="-31" cy="4" r="6" fill={SKIN[i]} /><circle cx="31" cy="4" r="6" fill={SKIN[i]} />
              <path d="M-30 -6C-30 -36 30 -36 30 -6C30 22 16 36 0 36S-30 22 -30 -6Z" fill={SKIN[i]} />
              <Front look={look} />
              <g className="student-lids" style={{ animationDelay: `${i * 730}ms` } as CSSProperties}><g className="student-eyes"><circle cx="-11" cy="4" r="3.6" fill={HAIR} /><circle cx="11" cy="4" r="3.6" fill={HAIR} /></g></g>
              <path d={i % 2 ? "M-7 17Q0 24 7 17" : "M-8 16Q0 28 8 16Z"} fill={i % 2 ? "none" : "#fff"} stroke="#7c3f22" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="-19" cy="14" r="4.5" fill="#e0685a" opacity="0.28" /><circle cx="19" cy="14" r="4.5" fill="#e0685a" opacity="0.28" />
            </g>
          </g>
        </g>
      ))}
    </svg>
  );
}
