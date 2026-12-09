import { ImageResponse } from "next/og";

export const alt =
  "Model Canary — a regression test suite for hosted language models";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * The link preview card.
 *
 * Generated rather than a static file so it stays in step with the palette,
 * and deliberately uses no webfont: a remote font fetch is one more thing
 * that can fail at build time for a decorative asset.
 */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#F2EEE5",
          padding: 72,
          fontFamily: "sans-serif",
        }}
      >
        {/* the wash, flattened — ImageResponse has no backdrop filters */}
        <div
          style={{
            position: "absolute",
            top: -160,
            left: -120,
            width: 640,
            height: 640,
            borderRadius: 999,
            background: "#6F8169",
            opacity: 0.22,
          }}
        />
        <div
          style={{
            position: "absolute",
            top: -80,
            right: -140,
            width: 560,
            height: 560,
            borderRadius: 999,
            background: "#C19A6B",
            opacity: 0.26,
          }}
        />

        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 999,
              background: "#6F8169",
              border: "7px solid #C19A6B",
            }}
          />
          <div style={{ fontSize: 34, fontWeight: 700, color: "#1A1915" }}>
            canary
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontSize: 76,
              fontWeight: 800,
              color: "#1A1915",
              lineHeight: 1.08,
              letterSpacing: -2,
              maxWidth: 940,
            }}
          >
            Hosted models change without a version bump.
          </div>
          <div
            style={{
              marginTop: 28,
              fontSize: 31,
              color: "#6B665C",
              maxWidth: 900,
              lineHeight: 1.4,
            }}
          >
            A regression test suite that scores model behaviour with code, and
            uses a pinned control group to tell a real change from a
            measurement artefact.
          </div>
        </div>

        <div style={{ display: "flex", gap: 40, fontSize: 24, color: "#6B665C" }}>
          <div>Every 6 hours</div>
          <div>·</div>
          <div>3 models, 2 families</div>
          <div>·</div>
          <div>Scored by code, not by an LLM</div>
        </div>
      </div>
    ),
    size,
  );
}
