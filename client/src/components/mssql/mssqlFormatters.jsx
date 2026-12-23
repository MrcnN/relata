export function formatSqlCellValue(val) {
  if (val === null || val === undefined) {
    return <span className="italic text-relata-text-secondary">NULL</span>;
  }
  if (typeof val === 'boolean') {
    return (
      <span className="font-mono text-[11px] font-semibold text-relata-blue">
        {val ? '1 (true)' : '0 (false)'}
      </span>
    );
  }
  if (typeof val === 'object') {
    return JSON.stringify(val);
  }
  return String(val);
}

export function formatEditableValue(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'boolean') return val ? '1' : '0';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}
