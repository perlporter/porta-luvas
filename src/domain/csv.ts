type Cell = string | number | null;

/** CSV para planilha brasileira: BOM, `;` e vírgula decimal. */
export function toCsv(headers: string[], rows: Cell[][]): string {
  const cell = (value: Cell) => {
    if (value === null) return "";
    if (typeof value === "number") return String(value).replace(".", ",");
    // texto que começa assim seria executado como fórmula pela planilha
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[;"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  return `\uFEFF${[headers, ...rows].map((row) => row.map(cell).join(";")).join("\r\n")}\r\n`;
}
