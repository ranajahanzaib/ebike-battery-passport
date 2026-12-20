function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function csvReport(rows: unknown[][], name: string) {
  const cell = (v: unknown) => {
    let s = String(v ?? "");
    if (/^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  save(
    new Blob([rows.map((r) => r.map(cell).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
    name,
  );
}
export async function shipmentReport(
  shipment: any,
  batteries: any[],
  findings: any[],
) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create(),
    font = await doc.embedFont(StandardFonts.Helvetica);
  let page = doc.addPage(),
    y = 790;
  const line = (s: string) => {
    if (y < 55) {
      page = doc.addPage();
      y = 790;
    }
    page.drawText(s.replace(/[^\x20-\x7E]/g, "?").slice(0, 95), {
      x: 40,
      y,
      size: 10,
      font,
      color: rgb(0.13, 0.18, 0.2),
    });
    y -= 16;
  };
  line("PackPassport | Shipment readiness dossier");
  line(shipment.reference + " | " + shipment.market);
  line("Assessment: " + new Date().toISOString().slice(0, 10));
  line("Ruleset: eu-lmt-review-2026-12");
  line("Source: https://eur-lex.europa.eu/eli/reg/2023/1542/oj");
  line("Data readiness only. This report does not certify compliance.");
  line("");
  for (const b of batteries.filter((b) => b.shipment_id === shipment.id)) {
    const f = findings.find((f) => f.id === b.id);
    line(
      b.serial +
        " | " +
        (f?.findings.map((x: any) => x.code + ": " + x.field).join("; ") ||
          "No findings"),
    );
  }
  const bytes = await doc.save();
  save(
    new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
    shipment.reference + ".pdf",
  );
}
