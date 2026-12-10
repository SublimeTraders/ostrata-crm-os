import "@/components/standard-views/standard-view-table-skeleton.css";

const ROW_WIDTHS = [72, 48, 64, 40, 56, 44, 68, 52, 60, 36] as const;

export function StandardViewTableSkeleton({
  columns = 5,
  rows = 10,
  label = "Loading",
}: {
  columns?: number;
  rows?: number;
  /** Accessible label for the busy region. */
  label?: string;
}) {
  const colCount = Math.max(1, Math.min(columns, 12));
  const rowCount = Math.max(1, Math.min(rows, 25));

  return (
    <div className="sv-table-skeleton" aria-busy="true" aria-label={label}>
      <table className="sv-table-skeleton-table">
        <thead className="sv-table-skeleton-head">
          <tr>
            {Array.from({ length: colCount }, (_, index) => (
              <th key={index} className="sv-table-skeleton-th" scope="col">
                <span className="sv-table-skeleton-block sv-table-skeleton-block--head" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rowCount }, (_, rowIndex) => (
            <tr key={rowIndex}>
              {Array.from({ length: colCount }, (_, colIndex) => (
                <td key={colIndex} className="sv-table-skeleton-td">
                  <span
                    className="sv-table-skeleton-block"
                    style={{
                      width: `${ROW_WIDTHS[(rowIndex + colIndex) % ROW_WIDTHS.length]}%`,
                    }}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
