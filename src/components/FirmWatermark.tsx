import { firmLogoSource } from "./FirmLogo";

// This is a low-contrast foreground overlay, not a background beneath the opaque
// quote tables/CAD. Use inline layout as PDF capture and print must match the preview.
export function FirmWatermark({ logoUrl, watermarkText, documentPage = false }: {
  logoUrl?: string; watermarkText?: string; documentPage?: boolean;
}) {
  const text = String(watermarkText || "").trim();
  const image = firmLogoSource(logoUrl);
  if (!text && !image) return null;
  return (
    <div data-firm-watermark aria-hidden="true" style={{
      position: "absolute", inset: 0, zIndex: 20, overflow: "hidden", pointerEvents: "none",
      userSelect: "none", display: "flex", alignItems: "center", justifyContent: "center",
    }}>
      <div style={{
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        width: "82%", maxWidth: documentPage ? 650 : 420, textAlign: "center",
        transform: "rotate(-18deg)", opacity: 0.12, gap: documentPage ? 12 : 8,
      }}>
        {image && <img key={image} src={image} alt="" style={{
          display: "block", width: documentPage ? 144 : 80, height: documentPage ? 144 : 80,
          maxWidth: "75%", objectFit: "contain", objectPosition: "center",
        }} onError={event => { event.currentTarget.style.display = "none"; }} />}
        {text && <div style={{
          color: "#334155", fontSize: documentPage ? 36 : 24, fontWeight: 800, letterSpacing: "0.06em",
          lineHeight: 1.15, textTransform: "uppercase", maxWidth: "100%", overflowWrap: "anywhere",
        }}>{text}</div>}
      </div>
    </div>
  );
}

