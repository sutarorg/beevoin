import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Beevo — Instagram comment-to-DM automation. A glossy white and violet robot bee mascot.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpengraphImage() {
  const mascot = await readFile(join(process.cwd(), "src/assets/og-mascot.png"));
  const src = `data:image/png;base64,${mascot.toString("base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "radial-gradient(80% 90% at 75% 50%, #ece5ff 0%, #f8f6ff 55%, #ffffff 100%)",
          padding: "72px 80px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: 640 }}>
          <div style={{ fontSize: 34, fontWeight: 800, color: "#0e0b2b", letterSpacing: -1 }}>Beevo</div>
          <div style={{ marginTop: 36, fontSize: 64, fontWeight: 800, lineHeight: 1.05, color: "#0e0b2b", letterSpacing: -2 }}>
            Turn Instagram comments into customers
          </div>
          <div style={{ marginTop: 28, fontSize: 28, color: "#4a4770", lineHeight: 1.35 }}>
            One private reply per matching comment. Clear plans in INR.
          </div>
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center" }}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <img src={src} width={420} height={413} style={{ objectFit: "contain" }} />
        </div>
      </div>
    ),
    { ...size },
  );
}
