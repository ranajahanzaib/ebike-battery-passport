import { tableFeatures, useTable } from "@tanstack/react-table";
const features = tableFeatures({});
type Shipment = {
  id: string;
  reference: string;
  market: string;
  target_date: string;
  count: number;
  passes: number;
};
const columns = [
  { accessorKey: "reference", header: "Shipment" },
  { accessorKey: "market", header: "Destination" },
  { accessorKey: "target_date", header: "Market date" },
  { accessorKey: "count", header: "Units" },
  { accessorKey: "passes", header: "Readiness" },
  { id: "action", header: "" },
];
export function ShipmentTable({
  data,
  onValidate,
}: {
  data: Shipment[];
  onValidate: (id: string) => void;
}) {
  const table = useTable({ features, columns, data });
  return (
    <table>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.id || c.accessorKey}>{c.header}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.getRowModel().rows.map((row) => {
          const s = row.original;
          return (
            <tr key={row.id}>
              <td className="mono">{s.reference}</td>
              <td>{s.market}</td>
              <td>{s.target_date}</td>
              <td>{s.count}</td>
              <td>
                <span className="pill">
                  {s.count ? Math.round((s.passes / s.count) * 100) : 0}% ready
                </span>
              </td>
              <td>
                <button onClick={() => onValidate(s.id)}>Validate</button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
