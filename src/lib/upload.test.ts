import { describe, it, expect } from "vitest";
import { validateLogoDataUrl } from "./upload";

describe("Shop Logo Upload Validation", () => {
  it("accepts null or empty input", () => {
    expect(validateLogoDataUrl(null)).toBeNull();
    expect(validateLogoDataUrl("")).toBeNull();
  });

  it("rejects SVG uploads to prevent XSS", () => {
    const svgData = `data:image/svg+xml;base64,${Buffer.from("<svg><script>alert(1)</script></svg>").toString("base64")}`;
    expect(() => validateLogoDataUrl(svgData)).toThrow(
      /SVG uploads are blocked/
    );
  });

  it("rejects mismatched PNG magic bytes", () => {
    const fakePng = `data:image/png;base64,${Buffer.from("not-a-real-png").toString("base64")}`;
    expect(() => validateLogoDataUrl(fakePng)).toThrow(/do not match/);
  });

  it("accepts a valid PNG with PNG magic bytes", () => {
    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
    ]);
    const validPng = `data:image/png;base64,${pngHeader.toString("base64")}`;
    expect(validateLogoDataUrl(validPng)).toBe(validPng);
  });
});
