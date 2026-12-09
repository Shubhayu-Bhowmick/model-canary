/**
 * The background wash: three soft colour blooms drifting behind the content.
 *
 * Kept deliberately faint. This sits under sparklines and 11px labels, and a
 * background that competes with a chart line has stopped being a background.
 * Pointer-events are off and it is aria-hidden — it carries no meaning.
 */
export function Watercolor() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
    >
      <div
        className="bloom"
        style={{
          top: "-18%",
          left: "-10%",
          width: "58vw",
          height: "58vw",
          background:
            "radial-gradient(circle, color-mix(in oklab, var(--color-sage) 58%, transparent), transparent 68%)",
          animation: "drift-a 34s ease-in-out infinite",
        }}
      />
      <div
        className="bloom"
        style={{
          top: "4%",
          right: "-16%",
          width: "52vw",
          height: "52vw",
          background:
            "radial-gradient(circle, color-mix(in oklab, var(--color-kraft) 48%, transparent), transparent 66%)",
          animation: "drift-b 41s ease-in-out infinite",
        }}
      />
      <div
        className="bloom"
        style={{
          bottom: "-24%",
          left: "28%",
          width: "60vw",
          height: "60vw",
          background:
            "radial-gradient(circle, color-mix(in oklab, var(--color-drift) 24%, transparent), transparent 70%)",
          animation: "drift-c 48s ease-in-out infinite",
        }}
      />
      <div
        className="bloom"
        style={{
          bottom: "6%",
          right: "4%",
          width: "40vw",
          height: "40vw",
          background:
            "radial-gradient(circle, color-mix(in oklab, var(--color-sage-deep) 32%, transparent), transparent 68%)",
          animation: "drift-a 56s ease-in-out infinite reverse",
        }}
      />
    </div>
  );
}
