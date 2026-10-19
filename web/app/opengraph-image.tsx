import { ImageResponse } from "next/og";

// Default share image for every page that doesn't provide its own
// (bird pages use the species photo instead).
export const alt = "plumes — a pocket field guide to birdsong";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0 96px",
          background: "linear-gradient(160deg, #2f6b3a 0%, #1d4526 60%, #0f2a17 100%)",
          color: "white",
        }}
      >
        <div style={{ fontSize: 132, letterSpacing: "0.2em", fontWeight: 300 }}>PLUMES</div>
        <div style={{ fontSize: 48, marginTop: 24, opacity: 0.9 }}>
          A field guide to the air around you
        </div>
        <div style={{ fontSize: 30, marginTop: 40, opacity: 0.65 }}>
          Record a bird’s song · identify it · build your atlas
        </div>
      </div>
    ),
    size,
  );
}
