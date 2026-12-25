import writeExcelFile from "write-excel-file/browser";

const bold = (value) => ({ value, fontWeight: "bold" });
const money = (value) => ({ value, type: Number, format: "#,##0.00" });

export function sheets({ head, lines, sum, categories, t }) {
  return [
    { sheet: "Entries", columns: [{ width: 12 }, { width: 11 }, { width: 16 }, { width: 44 }, { width: 14 }], data: [head.map(bold), ...lines.map(([date, kind, group, note, amount]) => [{ value: date || "" }, { value: kind }, { value: group }, { value: note }, money(amount)])] },
    { sheet: "Summary", columns: [{ width: 24 }, { width: 16 }], data: [
      [bold(t("Money in")), money(sum.earned)], [bold(t("Money out")), money(sum.spent)], [bold(t("Left over")), money(sum.left)], [null, null],
      [bold(t("By category")), null], ...categories.map((c) => [{ value: t(c.name) }, money(c.amount)])] },
  ];
}
export const workbook = (data) => writeExcelFile(sheets(data)).toBlob();
