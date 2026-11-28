import { ImageResponse } from "next/og";

/**
 * TEMPORARY favicon: a plain "B" letterform, not a designed mark.
 * Launch blocker — replace with an icon generated from the real Beevo logo (see docs/beevo/phase-1-handoff.md).
 */
export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0e0b2b", borderRadius: 14, color: "#ffffff", fontSize: 44, fontWeight: 800, fontFamily: "sans-serif" }}>
        B
      </div>
    ),
    { ...size },
  );
}
