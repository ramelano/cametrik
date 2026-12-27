import { describe, expect, it } from "vitest";
import { firmLogoSource } from "./FirmLogo";

describe("firm logo source", () => {
  it("accepts explicit image data, public URLs and relative assets", () => {
    for (const src of ["data:image/png;base64,AAAA", "data:image/svg+xml,%3Csvg%3E", "https://example.test/logo", "http://example.test/a.png", "blob:http://localhost/logo", "./assets/firm.png", "logos/firm.svg", "/files/firm", "../assets/mark.webp?v=2"]) {
      expect(firmLogoSource(src)).toBe(src);
    }
  });
  it("treats legacy monograms and unsupported schemes as absent", () => {
    for (const src of ["", "KD", "company logo.png", "javascript:foo.png", "file:/tmp/logo.png", "data:text/plain,logo.png", "//example.test/logo.png", "\\unc\\logo.png", "bad<logo.png"]) {
      expect(firmLogoSource(src)).toBe("");
    }
  });
});
