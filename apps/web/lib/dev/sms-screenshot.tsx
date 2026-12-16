import "server-only";

import { ImageResponse } from "next/og";

/**
 * A synthetic phone screenshot of an M-Pesa SMS, for Demo tools' image messages. Drawn
 * like a messages app (sender header, one grey bubble) so the model has to read pixels,
 * not text. The content is generated sample data, never a real message.
 */
export async function renderSmsScreenshot(text: string, time: string): Promise<Buffer> {
  const image = new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#ffffff",
        fontFamily: "sans-serif",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: "28px 0 18px",
          borderBottom: "1px solid #e5e7eb",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 64,
            height: 64,
            borderRadius: 32,
            background: "#16a34a",
            color: "#ffffff",
            fontSize: 28,
          }}
        >
          M
        </div>
        <div style={{ display: "flex", marginTop: 10, fontSize: 26, color: "#111827" }}>MPESA</div>
      </div>
      <div style={{ display: "flex", justifyContent: "center", marginTop: 22, fontSize: 18 }}>
        <span style={{ color: "#6b7280" }}>Today {time}</span>
      </div>
      <div style={{ display: "flex", padding: "18px 28px" }}>
        <div
          style={{
            display: "flex",
            maxWidth: 560,
            padding: "18px 22px",
            borderRadius: 26,
            background: "#f3f4f6",
            color: "#111827",
            fontSize: 25,
            lineHeight: 1.4,
          }}
        >
          {text}
        </div>
      </div>
    </div>,
    { width: 720, height: 640 },
  );
  return Buffer.from(await image.arrayBuffer());
}
