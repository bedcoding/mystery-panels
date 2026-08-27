import type { ReactNode } from "react";
import type { GameView } from "../../lib/game-navigation";

export type InvestigationGlyphName =
  | GameView
  | "pin"
  | "evidence"
  | "lock";

const paths: Record<InvestigationGlyphName, ReactNode> = {
  briefing: (
    <path d="M7 3.5h7l3 3V20.5H7zM14 3.5v3h3M10 11h4M10 14.5h4" />
  ),
  scene: (
    <path d="M4 19.5l5.7-5.7M14 4.5a5.5 5.5 0 11-3.9 1.6A5.5 5.5 0 0114 4.5z" />
  ),
  interview: <path d="M5 6.5h14v9H11l-4 3v-3H5zM9 10h6M9 12.8h4" />,
  board: <path d="M6 7l5-3 7 3-2 6 2 6H8l-2-6zM11 4l2 9m-7 0h10" />,
  accusation: <path d="M5 19.5h14M8 17V8m8 9V8M6 8h12L12 3zM4 21h16" />,
  pin: (
    <path d="M12 21s6-5.3 6-11a6 6 0 10-12 0c0 5.7 6 11 6 11zM12 7.5a2.5 2.5 0 110 5 2.5 2.5 0 010-5z" />
  ),
  evidence: <path d="M7 3.5h10v17H7zM9.5 8h5M9.5 11.5h5M9.5 15h3" />,
  lock: <path d="M7 10h10v9H7zM9 10V7a3 3 0 016 0v3M12 13.5v2" />,
};

export function InvestigationGlyph({
  name,
}: {
  name: InvestigationGlyphName;
}) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="glyph">
      {paths[name]}
    </svg>
  );
}
