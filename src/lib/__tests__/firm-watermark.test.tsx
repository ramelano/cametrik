import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { FirmWatermark } from "../../components/FirmWatermark";

describe("firm watermark", () => {
  it("renders document watermark above opaque document content, with subtle opacity and no interaction", () => {
    const output = renderToStaticMarkup(<FirmWatermark documentPage logoUrl="data:image/png;base64,eA==" watermarkText="KON-DES METAL" />);
    expect(output).toContain("data-firm-watermark");
    expect(output).toContain('aria-hidden="true"');
    expect(output).toContain("z-index:20");
    expect(output).toContain("pointer-events:none");
    expect(output).toContain("opacity:0.12");
    expect(output).toContain("KON-DES METAL");
    expect(output).toContain("width:144px");
    expect(output).toContain("data:image/png;base64,eA==");
  });
  it("uses text alone for a legacy monogram or missing logo", () => {
    const output = renderToStaticMarkup(<FirmWatermark logoUrl="KD" watermarkText="KON-DES METAL" />);
    expect(output).not.toContain("<img");
    expect(output).toContain("KON-DES METAL");
    expect(output).toContain("font-size:24px");
  });
  it("renders nothing without firm identity", () => {
    expect(renderToStaticMarkup(<FirmWatermark />)).toBe("");
  });
});
