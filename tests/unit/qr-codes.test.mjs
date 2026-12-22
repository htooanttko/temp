import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasScannableContrast, qrDesignSchema } from "../../features/qr-codes/schemas/qr.ts";
import QRCode from "qrcode";

describe("QR design validation", () => {
  it("uses a high-contrast default design", () => {
    assert.deepEqual(qrDesignSchema.parse({}), { foreground: "#111111", background: "#ffffff" });
  });

  it("rejects colours with insufficient contrast and malformed colours", () => {
    assert.equal(hasScannableContrast("#000000", "#ffffff"), true);
    assert.equal(hasScannableContrast("#777777", "#ffffff"), false);
    assert.equal(qrDesignSchema.safeParse({ foreground: "#777777", background: "#ffffff" }).success, false);
    assert.equal(qrDesignSchema.safeParse({ foreground: "red", background: "#ffffff" }).success, false);
  });

  it("renders PNG data URLs and SVG exports for a published destination", async () => {
    const png = await QRCode.toDataURL("https://mrantt.example/p/gift-test", { errorCorrectionLevel: "H", margin: 4 });
    const svg = await QRCode.toString("https://mrantt.example/p/gift-test", { type: "svg", errorCorrectionLevel: "H", margin: 4 });
    assert.match(png, /^data:image\/png;base64,/);
    assert.match(svg, /^<svg[\s>]/);
  });
});
