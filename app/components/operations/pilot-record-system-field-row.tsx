type Props = {
  label: string;
  value: string;
};

/** Read-only system metadata row (created date, created by, etc.). */
export function PilotRecordSystemFieldRow({ label, value }: Props) {
  return (
    <div className="pilot-record-field-row pilot-record-field-row--readonly">
      <span className="pilot-record-field-label">{label}</span>
      <div className="pilot-record-field-value-wrap">
        <span className="pilot-record-field-value">{value}</span>
      </div>
    </div>
  );
}
