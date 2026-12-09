/**
 * Three score series over fourteen runs: one subject that steps down, and two
 * controls on pinned weights that do not. The whole inferential claim of the
 * project in one picture — without the controls, the subject's dip is
 * ambiguous between the model changing and the harness changing.
 */
const WIDTH = 520;
const HEIGHT = 128;
const PAD = { top: 12, right: 8, bottom: 12, left: 8 };

function path(values: number[]) {
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const lo = 0.74;
  const hi = 0.98;
  return values
    .map((v, i) => {
      const x = PAD.left + (i / (values.length - 1)) * plotW;
      const y = PAD.top + (1 - (v - lo) / (hi - lo)) * plotH;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

const SUBJECT = [0.94, 0.95, 0.94, 0.93, 0.95, 0.94, 0.94, 0.95, 0.93, 0.94, 0.95, 0.94, 0.83, 0.81];
const CONTROL_A = [0.91, 0.9, 0.91, 0.92, 0.91, 0.9, 0.91, 0.91, 0.92, 0.9, 0.91, 0.91, 0.9, 0.91];
const CONTROL_B = [0.87, 0.88, 0.87, 0.86, 0.88, 0.87, 0.88, 0.87, 0.86, 0.88, 0.87, 0.87, 0.88, 0.87];

export function ControlGroupFigure() {
  return (
    <figure className="m-0">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="Over fourteen nightly runs the subject model's score steps down at the end while two pinned control models stay flat."
        className="w-full"
      >
        <path
          d={path(SUBJECT)}
          fill="none"
          stroke="var(--color-drift)"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d={path(CONTROL_A)}
          fill="none"
          stroke="var(--color-ink-3)"
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d={path(CONTROL_B)}
          fill="none"
          stroke="var(--color-ink-3)"
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeDasharray="3 3"
        />
      </svg>

      <figcaption className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="block h-0.5 w-6 bg-drift" />
          <span className="font-mono text-ink">subject</span>
          <span className="text-ink-2">floating alias</span>
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="block h-0.5 w-6 bg-ink-3" />
          <span className="font-mono text-ink">control</span>
          <span className="text-ink-2">pinned weights</span>
        </span>
        <span className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="block h-0.5 w-6 bg-ink-3 opacity-60"
          />
          <span className="font-mono text-ink">replica</span>
          <span className="text-ink-2">same weights, second host</span>
        </span>
      </figcaption>
    </figure>
  );
}
