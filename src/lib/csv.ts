import Decimal from "decimal.js";

export function preprocessCsvText(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length > 2) {
        if (/,""[^,]/.test(trimmed)) {
          const inner = trimmed.slice(1, -1);
          return inner.replace(/""/g, '"');
        }
      }
      return line;
    })
    .join("\n");
}

export function detectDelimiter(text: string): string {
  const firstLine = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) return ",";
  const semicolons = (firstLine.match(/;/g) || []).length;
  const commas = (firstLine.match(/,/g) || []).length;
  return semicolons >= commas ? ";" : ",";
}

export function parseCsv(text: string, delimiter = ","): string[][] {
  const cleanedText = preprocessCsvText(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < cleanedText.length; i++) {
    const char = cleanedText[i];
    if (inQuotes) {
      if (char === '"') {
        if (cleanedText[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') inQuotes = true;
    else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

export function parseAmount(value: unknown): number {
  if (value == null) return 0;
  const raw = String(value).trim();
  if (!raw) return 0;
  const withoutCurrency = raw.replace(/[^0-9,.-]/g, "");
  const lastComma = withoutCurrency.lastIndexOf(",");
  const lastDot = withoutCurrency.lastIndexOf(".");
  let normalized = withoutCurrency;

  if (lastComma > lastDot) {
    normalized = withoutCurrency.replace(/\./g, "").replace(",", ".");
  } else {
    normalized = withoutCurrency.replace(/,/g, "");
  }

  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseAmountDecimal(value: unknown): Decimal {
  if (value == null) return new Decimal(0);
  const raw = String(value).trim();
  if (!raw) return new Decimal(0);
  const withoutCurrency = raw.replace(/[^0-9,.-]/g, "");
  const lastComma = withoutCurrency.lastIndexOf(",");
  const lastDot = withoutCurrency.lastIndexOf(".");
  let normalized = withoutCurrency;

  if (lastComma > lastDot) {
    normalized = withoutCurrency.replace(/\./g, "").replace(",", ".");
  } else {
    normalized = withoutCurrency.replace(/,/g, "");
  }

  if (!normalized || normalized === "." || normalized === "-") return new Decimal(0);
  try {
    const parsed = new Decimal(normalized);
    return parsed.isFinite() ? parsed : new Decimal(0);
  } catch {
    return new Decimal(0);
  }
}
