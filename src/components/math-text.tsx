import * as React from "react";

// Comparison signs, the blank box and the game's marks, drawn as strokes. None of the bundled faces has these
// characters, so as text they fall back to whatever the machine owns: a different shape on every device (and `strata-visual`
// refuses the shot). Each is an `img` named by the character, so roles and names read as if it were text.

const PATHS: Record<string, React.ReactNode> = {
  "≤": <path d="M19 4 6 10l13 6M6 21h13" />,
  "≥": <path d="m5 4 13 6-13 6M5 21h13" />,
  "≠": <path d="M5 9h14M5 15h14M16 4 8 20" />,
  "▢": <rect x="4" y="4" width="16" height="16" rx="2" />,
  "★": <path d="m12 3 2.7 6 6.3.6-4.8 4.3 1.4 6.4L12 17l-5.6 3.3 1.4-6.4L3 9.6 9.3 9Z" fill="currentColor" />,
  "□": <rect x="4" y="4" width="16" height="16" />,
  "■": <rect x="4" y="4" width="16" height="16" fill="currentColor" />,
  "△": <path d="M12 4 21 20H3Z" />,
  "▲": <path d="M12 4 21 20H3Z" fill="currentColor" />,
  "○": <circle cx="12" cy="12" r="8.5" />,
  "●": <circle cx="12" cy="12" r="8.5" fill="currentColor" />,
  "◇": <path d="m12 3 8 9-8 9-8-9Z" />,
  "◆": <path d="m12 3 8 9-8 9-8-9Z" fill="currentColor" />,
  "☆": <path d="m12 3 2.7 6 6.3.6-4.8 4.3 1.4 6.4L12 17l-5.6 3.3 1.4-6.4L3 9.6 9.3 9Z" />,
  "♥": <path d="M12 20 4 12a5 5 0 0 1 8-6 5 5 0 0 1 8 6Z" fill="currentColor" />,
  "♡": <path d="M12 20 4 12a5 5 0 0 1 8-6 5 5 0 0 1 8 6Z" />,
  "↷": <path d="M4 18a8 8 0 0 1 15-4M20 7v7h-7" />,
};

const DRAWN = new RegExp(`([${Object.keys(PATHS).join("")}])`);

/** Text with the signs no bundled face has drawn as inline strokes. */
export function MathText({ children }: { children: string }) {
  return (
    <>
      {children.split(DRAWN).map((part, i) => {
        const path = PATHS[part];
        return path ? (
          <svg
            key={i}
            role="img"
            aria-label={part}
            viewBox="0 0 24 24"
            width="0.9em"
            height="0.9em"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="inline-block align-middle"
          >
            {path}
          </svg>
        ) : (
          part
        );
      })}
    </>
  );
}
