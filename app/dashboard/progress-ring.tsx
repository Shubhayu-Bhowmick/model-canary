/**
 * Baseline collection progress.
 *
 * Borrowed from the reference's "overall progress" dial, and it earns its
 * place here: until the trailing window is full, no alert can fire, so "how
 * close is the detector to working" is genuinely the first thing to know.
 */
export function ProgressRing({
  value,
  total,
  size = 104,
}: {
  value: number;
  total: number;
  size?: number;
}) {
  const stroke = 6;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.min(value / total, 1);
  const complete = ratio >= 1;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`${value} of ${total} baseline runs recorded`}
        className="-rotate-90"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-rule)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={complete ? "var(--color-sage-deep)" : "var(--color-kraft)"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${circumference * ratio} ${circumference}`}
          className="draw"
          style={
            {
              "--draw-length": circumference * ratio,
              "--delay": "320ms",
            } as React.CSSProperties
          }
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-lg font-semibold leading-none">
          {value}
          <span className="text-ink-3">/{total}</span>
        </span>
        <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.06em] text-ink-2">
          baseline
        </span>
      </div>
    </div>
  );
}
