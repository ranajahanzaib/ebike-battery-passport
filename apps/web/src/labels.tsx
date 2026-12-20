import QRCode from "qrcode";
import { useEffect, useState } from "react";
type Battery = { passport_id: string; serial: string };
function download(data: Blob, name: string) {
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const options = {
  errorCorrectionLevel: "M" as const,
  margin: 4,
  width: 512,
  color: { dark: "#000000", light: "#ffffff" },
};
export function LabelStudio({
  batteries,
  record,
}: {
  batteries: Battery[];
  record: (id: string) => Promise<any>;
}) {
  const [selected, setSelected] = useState(""),
    [size, setSize] = useState(40),
    [margin, setMargin] = useState(10),
    [perRow, setPerRow] = useState(3),
    [preview, setPreview] = useState(""),
    [message, setMessage] = useState("");
  const url = (id: string) => location.origin + "/p/" + encodeURIComponent(id);
  useEffect(() => {
    if (selected)
      void QRCode.toDataURL(url(selected), options).then(setPreview);
  }, [selected]);
  async function generate(kind: "png" | "svg" | "zip" | "pdf") {
    try {
      const ids =
        kind === "zip" || kind === "pdf"
          ? batteries.map((b) => b.passport_id)
          : [selected];
      if (!ids.length || ids.some((id) => !id)) return;
      for (const id of ids)
        if (!(await record(id))) throw Error("Label recording failed");
      if (kind === "png") {
        const data = await QRCode.toDataURL(url(selected), options);
        const a = document.createElement("a");
        a.href = data;
        a.download = selected + ".png";
        a.click();
      }
      if (kind === "svg")
        download(
          new Blob(
            [await QRCode.toString(url(selected), { ...options, type: "svg" })],
            { type: "image/svg+xml" },
          ),
          selected + ".svg",
        );
      if (kind === "zip") {
        const { zipSync, strToU8 } = await import("fflate");
        const files: Record<string, Uint8Array> = {};
        for (const id of ids)
          files[id + ".svg"] = strToU8(
            await QRCode.toString(url(id), { ...options, type: "svg" }),
          );
        download(
          new Blob([new Uint8Array(zipSync(files))], {
            type: "application/zip",
          }),
          "passport-labels.zip",
        );
      }
      if (kind === "pdf") {
        const { PDFDocument } = await import("pdf-lib");
        const pdf = await PDFDocument.create(),
          mm = 72 / 25.4;
        const width = 210 * mm,
          height = 297 * mm,
          dim = size * mm,
          gap = margin * mm,
          cols = Math.min(perRow, Math.floor((width - 2 * gap) / dim));
        if (cols < 1 || dim + 20 > height - 2 * gap)
          throw Error("Labels do not fit on A4");
        let page = pdf.addPage([width, height]),
          row = 0,
          col = 0;
        for (const id of ids) {
          if (gap + (row + 1) * (dim + 16) > height - gap) {
            page = pdf.addPage([width, height]);
            row = 0;
          }
          const png = await pdf.embedPng(
            await QRCode.toDataURL(url(id), options),
          );
          const x = gap + col * dim,
            y = height - gap - row * (dim + 16) - dim;
          page.drawImage(png, { x, y, width: dim, height: dim });
          page.drawText(id.replace(/[^\x20-\x7e]/g, "?").slice(0, 35), {
            x,
            y: y - 10,
            size: 6,
          });
          if (++col === cols) {
            col = 0;
            row++;
          }
        }
        download(
          new Blob([new Uint8Array(await pdf.save())], {
            type: "application/pdf",
          }),
          "passport-labels.pdf",
        );
      }
      setMessage("Labels generated. Physical placement remains unverified.");
    } catch (e) {
      setMessage(String(e));
    }
  }
  return (
    <section>
      <h2>QR label studio</h2>
      <p>Labels link to the stable public passport URL.</p>
      <label>
        Published passport{" "}
        <select value={selected} onChange={(e) => setSelected(e.target.value)}>
          <option value="">Select passport</option>
          {batteries.map((b) => (
            <option key={b.passport_id} value={b.passport_id}>
              {b.serial}
            </option>
          ))}
        </select>
      </label>
      <div className="panels">
        <div className="dialog">
          {preview ? (
            <img
              src={preview}
              alt="QR label preview"
              style={{ width: size * 3 }}
            />
          ) : (
            <p>Select a published passport.</p>
          )}
          <code>{selected}</code>
        </div>
        <div className="dialog">
          <label>
            Label size (mm)
            <input
              type="number"
              min="20"
              max="80"
              value={size}
              onChange={(e) =>
                setSize(Math.min(80, Math.max(20, Number(e.target.value))))
              }
            />
          </label>
          <label>
            Page margin (mm)
            <input
              type="number"
              min="0"
              max="40"
              value={margin}
              onChange={(e) =>
                setMargin(Math.min(40, Math.max(0, Number(e.target.value))))
              }
            />
          </label>
          <label>
            Labels per row
            <input
              type="number"
              min="1"
              max="8"
              value={perRow}
              onChange={(e) =>
                setPerRow(
                  Math.min(8, Math.max(1, Math.floor(Number(e.target.value)))),
                )
              }
            />
          </label>
          <p>A4 sheets</p>
        </div>
      </div>
      <div className="actions">
        {(["png", "svg", "zip", "pdf"] as const).map((k) => (
          <button
            key={k}
            disabled={
              !batteries.length || (["png", "svg"].includes(k) && !selected)
            }
            onClick={() => void generate(k)}
          >
            Download {k.toUpperCase()}
          </button>
        ))}
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
