/** A score series over recent runs. Terracotta only when something moved. */
export function Sparkline({
  values,
  drifted = false,
  delayMs = 0,
}: {
  values: number[];
  drifted?: boolean;
  delayMs?: number;
}) {
  const W = 104;
  const H = 24;
  const PAD = 3;

  if (values.length === 0) {
    return <div className="h-6 w-26 text-xs text-ink-3">no data</div>;
  }

  // A fixed 0.7–1.0 window rather than auto-scaling. Auto-scaling makes a
  // flat series look volatile, which is the opposite of what this has to show.
  const lo = Math.min(0.7, ...values);
  const hi = 1;
  const span = hi - lo || 1;
  const y = (v: number) => PAD + (1 - (v - lo) / span) * (H - PAD * 2);
  const x = (i: number) => (values.length === 1 ? W : (i / (values.length - 1)) * W);

  const d = values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const last = values[values.length - 1];

  return (
    <svg
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      aria-hidden="true"
      className="block overflow-visible"
    >
      {values.length > 1 && (
        <path
          d={d}
          fill="none"
          stroke={drifted ? "var(--color-drift)" : "var(--color-ink-2)"}
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          className="draw"
          style={
            { "--draw-length": W * 1.6, "--delay": `${delayMs}ms` } as React.CSSProperties
          }
        />
      )}
      <circle
        cx={x(values.length - 1)}
        cy={y(last)}
        r="2.4"
        fill={drifted ? "var(--color-drift)" : "var(--color-ink-2)"}
        className="rise"
        style={{ "--delay": `${delayMs + 700}ms` } as React.CSSProperties}
      />
    </svg>
  );
}
