import jsQR from "jsqr";
import { PNG } from "pngjs";
import QRCode from "qrcode";
import { expect, it } from "vitest";
it("round trips a stable public passport URL", async () => {
  const url =
    "https://passports.example/p/8c7b15dd-2a09-4c42-bf07-03a199e88924";
  const image = PNG.sync.read(
    await QRCode.toBuffer(url, {
      errorCorrectionLevel: "M",
      margin: 4,
      width: 512,
    }),
  );
  const decoded = jsQR(
    new Uint8ClampedArray(image.data),
    image.width,
    image.height,
  );
  expect(decoded?.data).toBe(url);
});
