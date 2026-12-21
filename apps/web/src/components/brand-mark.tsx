import { cn } from "@/lib/utils";

/**
 * The Last Mile Workflow logo: a loop that ends in an arrow, with a spark inside, on the
 * brand's dark tile. Drawn from `.assets-toolbox/assets/icon-compose/compose.svg`, the
 * source of the favicons and app icons, so the sidebar matches the browser tab.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="-436.33 263.15 194 194"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
      className={cn("shrink-0 overflow-hidden rounded-lg", className)}
    >
      <rect x="-436.33" y="263.15" width="194" height="194" fill="#221702" />
      <g transform="translate(-97.077667 -3.10238)">
        <g
          transform="translate(15.248269 4.505277) matrix(4.246673 0 0 4.59321 -325.444725 280.666042)"
          fill="#f59e0b"
          stroke="#ef4444"
        >
          <polygon points="23.59 19.41 26 22 21 22 21 24 26 24 23.59 26.59 25 28 30 23 25 18 23.59 19.41" />
          <path d="M13,6A9,9,0,0,0,5.52,20l1.66-1.11A7,7,0,1,1,13,22H2v2H13A9,9,0,0,0,13,6Z" />
        </g>
        <path
          d="M44 29L45.2 31.8L48 33L45.2 34.2L44 37L42.8 34.2L40 33L42.8 31.8L44 29Z"
          fill="#ef4444"
          transform="matrix(6.740221 0 0 5.370559 -553.648771 175.323778)"
        />
      </g>
    </svg>
  );
}
