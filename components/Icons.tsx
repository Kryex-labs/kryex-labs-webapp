/* Stroke icons, lifted from the product's own sprite so the frame matches
   the app glyph-for-glyph. All inherit currentColor. */

/* Callers pass className and occasionally style/aria overrides, so accept
   the full SVG prop surface rather than a hand-rolled subset. */
type P = Omit<React.SVGProps<SVGSVGElement>, "viewBox" | "children">;

const S = ({ className = "ico", children, ...rest }: P & { children: React.ReactNode }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
    {children}
  </svg>
);

export const PanelLeft = (p: P) => (
  <S {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><line x1="9" y1="4" x2="9" y2="20" /></S>
);
export const Search = (p: P) => (
  <S {...p}><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.2" y2="16.2" /></S>
);
export const ChevronDown = (p: P) => <S {...p}><polyline points="6 9 12 15 18 9" /></S>;
export const ChevronRight = (p: P) => <S {...p}><polyline points="9 6 15 12 9 18" /></S>;
export const Contrast = (p: P) => (
  <S {...p}><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none" /></S>
);
export const Terminal = (p: P) => (
  <S {...p}><polyline points="4 6 10 12 4 18" /><line x1="13" y1="18" x2="20" y2="18" /></S>
);
export const Minus = (p: P) => <S {...p}><line x1="5" y1="12" x2="19" y2="12" /></S>;
export const Mic = (p: P) => (
  <S {...p}>
    <rect x="9" y="2" width="6" height="11" rx="3" />
    <path d="M5 10v2a7 7 0 0 0 14 0v-2" />
    <line x1="12" y1="19" x2="12" y2="22" />
    <line x1="9" y1="22" x2="15" y2="22" />
  </S>
);
export const MicOff = (p: P) => (
  <S {...p}>
    <line x1="2" y1="2" x2="22" y2="22" />
    <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V5a3 3 0 0 0-5.94-.6" />
    <path d="M17 10v2a5 5 0 0 1-.11 1.06M5 10v2a7 7 0 0 0 11.85 5.02" />
    <line x1="12" y1="19" x2="12" y2="22" />
    <line x1="9" y1="22" x2="15" y2="22" />
  </S>
);
export const Square = (p: P) => <S {...p}><rect x="5" y="5" width="14" height="14" rx="1.5" /></S>;
export const Clock = (p: P) => (
  <S {...p}><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 16 14" /></S>
);
export const Pause = (p: P) => (
  <S {...p}><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></S>
);
export const Play = (p: P) => <S {...p}><path d="M7 4l13 8-13 8V4z" fill="currentColor" stroke="none" /></S>;
export const X = (p: P) => (
  <S {...p}><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></S>
);
export const Plus = (p: P) => (
  <S {...p}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></S>
);
export const Paperclip = (p: P) => (
  <S {...p}><path d="M21 11.5l-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8L13 4a3.7 3.7 0 0 1 5.2 5.2L10 17.4a1.85 1.85 0 0 1-2.6-2.6L15 7.2" /></S>
);
export const Refresh = (p: P) => (
  <S {...p}><path d="M21 12a9 9 0 1 1-2.6-6.4" /><polyline points="21 3 21 9 15 9" /></S>
);
export const Globe = (p: P) => (
  <S {...p}><circle cx="12" cy="12" r="9" /><line x1="3" y1="12" x2="21" y2="12" /><path d="M12 3a13.5 13.5 0 0 1 0 18a13.5 13.5 0 0 1 0-18z" /></S>
);
export const Layers = (p: P) => (
  <S {...p}><polygon points="12 2 22 8.5 12 15 2 8.5" /><polyline points="2 15.5 12 22 22 15.5" /></S>
);
export const ArrowLeft = (p: P) => (
  <S {...p}><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></S>
);
export const ArrowRight = (p: P) => (
  <S {...p}><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></S>
);
export const Alert = (p: P) => (
  <S {...p}><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12" y2="17.01" /></S>
);
export const Check = (p: P) => <S {...p}><polyline points="4.5 12.5 9.5 17.5 19.5 6.5" /></S>;
export const List = (p: P) => (
  <S {...p}>
    <line x1="9" y1="6" x2="20" y2="6" /><line x1="9" y1="12" x2="20" y2="12" /><line x1="9" y1="18" x2="20" y2="18" />
    <line x1="4.5" y1="6" x2="4.51" y2="6" /><line x1="4.5" y1="12" x2="4.51" y2="12" /><line x1="4.5" y1="18" x2="4.51" y2="18" />
  </S>
);
export const Spark = (p: P) => (
  <S {...p}><path d="M12 2l1.9 6.1a2 2 0 0 0 1.3 1.3L21 11.3a.75.75 0 0 1 0 1.4l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21.7a.75.75 0 0 1-1.4 0l-1.9-5.8a2 2 0 0 0-1.3-1.3L1.6 12.7a.75.75 0 0 1 0-1.4l5.8-1.9a2 2 0 0 0 1.3-1.3L10.6 2a.75.75 0 0 1 1.4 0z" fill="currentColor" stroke="none" /></S>
);
export const Pencil = (p: P) => (
  <S {...p}><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z" /></S>
);
export const Send = (p: P) => (
  <S {...p}><line x1="12" y1="19" x2="12" y2="5" /><polyline points="5 12 12 5 19 12" /></S>
);
export const Shield = (p: P) => (
  <S {...p}><path d="M12 2.5l7 3v5c0 4.5-3 8.3-7 9.5-4-1.2-7-5-7-9.5v-5l7-3z" /></S>
);
export const Chat = (p: P) => (
  <S {...p}><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-2.9-.37-4.1-1L3 20l1-5.4A8.5 8.5 0 1 1 21 11.5z" /></S>
);
export const Code = (p: P) => (
  <S {...p}><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></S>
);
export const Pr = (p: P) => (
  <S {...p}>
    <circle cx="6" cy="6" r="2.6" /><circle cx="6" cy="18" r="2.6" /><circle cx="18" cy="18" r="2.6" />
    <line x1="6" y1="8.6" x2="6" y2="15.4" /><path d="M13 6h2.5A2.5 2.5 0 0 1 18 8.5v6.9" /><polyline points="15.5 3.5 13 6 15.5 8.5" />
  </S>
);
export const Folder = (p: P) => (
  <S {...p}><path d="M20 20H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2z" /></S>
);
export const MoreVert = (p: P) => (
  <S {...p}>
    <circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
    <circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none" />
  </S>
);
export const Bell = (p: P) => (
  <S {...p}><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></S>
);
export const Expand = (p: P) => (
  <S {...p}>
    <polyline points="15 3 21 3 21 9" /><polyline points="9 21 3 21 3 15" />
    <line x1="21" y1="3" x2="14" y2="10" /><line x1="3" y1="21" x2="10" y2="14" />
  </S>
);
export const Database = (p: P) => (
  <S {...p}>
    <ellipse cx="12" cy="5" rx="8" ry="3" />
    <path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
    <path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
  </S>
);
export const Lock = (p: P) => (
  <S {...p}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></S>
);
export const Server = (p: P) => (
  <S {...p}>
    <rect x="3" y="4" width="18" height="7" rx="2" /><rect x="3" y="13" width="18" height="7" rx="2" />
    <line x1="7" y1="7.5" x2="7.01" y2="7.5" /><line x1="7" y1="16.5" x2="7.01" y2="16.5" />
  </S>
);
/* Brain — used for "agent memory" specifically, not general layers/stack
   iconography. Two symmetric hemispheres split by a center line reads
   unambiguously as memory/cognition at 13-15px, where a literal robot
   glyph collapses into noise. */
export const Brain = (p: P) => (
  <S {...p}>
    <path d="M9.5 3.5c-1.7 0-3 1.3-3 3 0 .3 0 .6.1.9C5.1 8 4.5 9.1 4.5 10.3c0 1 .4 1.9 1 2.6-.4.6-.6 1.3-.6 2.1 0 2 1.6 3.6 3.6 3.6.3 0 .6 0 .9-.1.5 1 1.5 1.6 2.6 1.6" />
    <path d="M14.5 3.5c1.7 0 3 1.3 3 3 0 .3 0 .6-.1.9 1.5.6 2.1 1.7 2.1 2.9 0 1-.4 1.9-1 2.6.4.6.6 1.3.6 2.1 0 2-1.6 3.6-3.6 3.6-.3 0-.6 0-.9-.1-.5 1-1.5 1.6-2.6 1.6" />
    <path d="M12 3.5v17" />
  </S>
);
export const Flag = (p: P) => (
  <S {...p}><path d="M5 21V4" /><path d="M5 4h13l-3 4 3 4H5" /></S>
);

/* Reporting/monitoring glyph — used for Kryex Admin in SystemDiagram,
   since that panel is where an org's activity is monitored and
   configured, not where policy is enforced (that's Shield, on Cloud). */
export const BarChart = (p: P) => (
  <S {...p}>
    <line x1="5" y1="20" x2="5" y2="11" />
    <line x1="12" y1="20" x2="12" y2="4" />
    <line x1="19" y1="20" x2="19" y2="15" />
  </S>
);

/* Copy-to-clipboard — two overlapping rounded rectangles, the standard
   "copy" glyph. Paperclip was being used for this on docs pages and read
   as an attachment/pin, not a copy action — this is the unambiguous one. */
export const Copy = (p: P) => (
  <S {...p}>
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M6 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V6" />
  </S>
);

/* Hamburger — mobile nav trigger. Distinct from List (which has bullet
   dots for a content list) — three plain even lines, the universal menu
   glyph. */
export const Menu = (p: P) => (
  <S {...p}><line x1="4" y1="7" x2="20" y2="7" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="17" x2="20" y2="17" /></S>
);

export const Cpu = (p: P) => (
  <S {...p}>
    <rect x="6" y="6" width="12" height="12" rx="2" /><rect x="9.5" y="9.5" width="5" height="5" rx="1" />
    <line x1="10" y1="2.5" x2="10" y2="6" /><line x1="14" y1="2.5" x2="14" y2="6" />
    <line x1="10" y1="18" x2="10" y2="21.5" /><line x1="14" y1="18" x2="14" y2="21.5" />
    <line x1="2.5" y1="10" x2="6" y2="10" /><line x1="2.5" y1="14" x2="6" y2="14" />
    <line x1="18" y1="10" x2="21.5" y2="10" /><line x1="18" y1="14" x2="21.5" y2="14" />
  </S>
);

export const Download = (p: P) => (
  <S {...p}>
    <line x1="12" y1="4" x2="12" y2="15" />
    <polyline points="7.5 10.5 12 15 16.5 10.5" />
    <line x1="5" y1="19.5" x2="19" y2="19.5" />
  </S>
);

export const Info = (p: P) => (
  <S {...p}>
    <circle cx="12" cy="12" r="9" />
    <line x1="12" y1="11" x2="12" y2="16.5" />
    <line x1="12" y1="7.5" x2="12" y2="7.51" />
  </S>
);

export const Building = (p: P) => (
  <S {...p}>
    <rect x="5" y="3" width="10" height="18" rx="1" />
    <line x1="8" y1="7" x2="8" y2="7.01" /><line x1="12" y1="7" x2="12" y2="7.01" />
    <line x1="8" y1="11" x2="8" y2="11.01" /><line x1="12" y1="11" x2="12" y2="11.01" />
    <line x1="8" y1="15" x2="8" y2="15.01" /><line x1="12" y1="15" x2="12" y2="15.01" />
    <path d="M15 9h4v12h-4" />
  </S>
);

/* The Kryex mark — the real logo asset (public/kryex-mark.png), not an
   approximation. This used to be a hand-drawn inline SVG standing in
   for it; replaced everywhere it was used (Nav brand mark, the BYOM
   orbit center, the Comparison "sits underneath all of it" band, and
   the Deployment mode source-logo list) once the real file was
   supplied — same export name and call signature everywhere on
   purpose, so every existing call site picked it up with no changes. */
export const KryexMark = ({ className, alt = "Kryex" }: { className?: string; alt?: string }) => (
  <img src="/kryex-mark.png" alt={alt} className={className} style={{ objectFit: "contain" }} />
);
