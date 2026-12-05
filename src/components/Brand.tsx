/**
 * Logo candidate 3, "G node": a square G whose top stroke stops short; the
 * separate node square finishes it. On dark grounds the mark sits on a brand
 * tile (Mirae's rule for red on ink, kept for the green); on paper it is ink
 * with a brand-coloured node.
 */
export const MARK = {
  viewBox: "0 0 100 100",
  stroke: "M64 22H22V78H78V52H54",
  strokeWidth: 12,
  node: "M76 16H88V28H76Z",
};

export function Mark({ size = 20, color = "#f6f5f2", node = color, title }: { size?: number; color?: string; node?: string; title?: string }) {
  return (
    // The logo, not an icon: it is labelled by its lockup or marked decorative.
    // eslint-disable-next-line superpos/icon-needs-label
    <svg viewBox={MARK.viewBox} width={size} height={size} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <path d={MARK.stroke} fill="none" stroke={color} strokeWidth={MARK.strokeWidth} strokeLinecap="square" strokeLinejoin="miter" />
      <path d={MARK.node} fill={node} />
    </svg>
  );
}

/** Sidebar lockup: tile + GENERATIONAL (bold) PROFITS (light). */
export function Lockup() {
  return (
    <span className="gp-lockup" aria-label="Generational Profits">
      <span className="gp-tile">
        <Mark size={20} />
      </span>
      <span className="gp-lockup-word" aria-hidden="true">
        <b>GENERATIONAL</b>
        <span>PROFITS</span>
      </span>
    </span>
  );
}
