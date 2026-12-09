import type { ReactNode } from "react";

/**
 * The site shell: a saturated field with the page inset on a rounded canvas.
 *
 * Everything lives on one floating panel rather than running edge to edge.
 * It frames the content as a document — which suits a project whose whole
 * argument is about measurement and apparatus — and the blueprint grid is
 * doing real work rather than decoration: it reads as graph paper, which is
 * what this is.
 */
export function Canvas({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-sage-deep p-2 sm:p-4">
      <div className="canvas-panel relative min-h-[calc(100vh-1rem)] overflow-hidden rounded-[28px] bg-paper sm:min-h-[calc(100vh-2rem)] sm:rounded-[36px]">
        {children}
      </div>
    </div>
  );
}

/** A corner block flush with the panel edge, as the reference does its CTA. */
export function CornerAction({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="absolute right-0 top-0 z-20 hidden items-center gap-2.5 rounded-bl-[28px] bg-sage-deep px-8 py-6 text-sm font-semibold text-paper transition-colors hover:bg-ink lg:inline-flex"
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 2.5l2.9 5.9 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.4l1.2-6.5L2.5 9.3l6.6-.9z" />
      </svg>
      {children}
    </a>
  );
}
