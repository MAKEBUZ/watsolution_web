// Input is a local JSON export of Excel cells B:G plus the original row number.
// Workbook contents are data only. No formulas, macros or instructions are executed.
function planCensus(rows) {
  const groups = new Map();
  for (const r of rows) {
    if (!r.B || !r.C) throw Error(`Missing subscriber/name at row ${r.row}`);
    const normalized = { row: r.row, subscriberNumber: String(r.B).trim(), fullName: r.C.trim(),
      street: r.D?.trim() || null, neighborhood: r.E?.trim() || 'Juanoy Alto',
      documentNumber: r.F?.trim() || null, phone: r.G?.trim() || null };
    if (normalized.documentNumber && !/^\d{1,64}$/.test(normalized.documentNumber)) throw Error(`Invalid identification at row ${r.row}`);
    const list = groups.get(normalized.subscriberNumber) || [];
    list.push(normalized); groups.set(normalized.subscriberNumber, list);
  }
  const records = [], conflicts = [], duplicates = [];
  for (const group of groups.values()) {
    const same = group.every(r => ['fullName','street','neighborhood','documentNumber','phone'].every(k => r[k] === group[0][k]));
    if (!same) { conflicts.push(group); continue; }
    const record = { ...group[0], sourceRows: group.map(r => r.row) };
    record.activate = Boolean(record.documentNumber && /^3\d{9}$/.test(record.phone || ''));
    records.push(record);
    if (group.length > 1) duplicates.push(group.map(r => r.row));
  }
  const documents = new Set();
  for (const r of records) {
    if (r.documentNumber && documents.has(r.documentNumber)) throw Error(`Duplicate identification at row ${r.row}`);
    if (r.documentNumber) documents.add(r.documentNumber);
  }
  return { records, conflicts, duplicates };
}
module.exports = { planCensus };
