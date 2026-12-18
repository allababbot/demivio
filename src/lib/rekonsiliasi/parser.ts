import Decimal from "decimal.js";
import * as XLSX from "xlsx";
import { detectDelimiter, parseAmountDecimal, parseCsv } from "$lib/csv";

export interface CoretaxRow {
  npwp: string;
  nama: string;
  noFaktur: string;
  tanggal: string;
  dpp: Decimal;
  dppNilaiLain: Decimal;
  ppn: Decimal;
  referensi: string;
}

export interface AppRow {
  noFakturApp: string;
  referensi: string;
  dpp: Decimal;
  ppn: Decimal;
}

export interface RekonRow {
  referensi: string;
  // Coretax
  npwp: string;
  nama: string;
  noFaktur: string;
  tanggal: string;
  dppCoretax: Decimal | null;
  dppNilaiLainCoretax: Decimal | null;
  ppnCoretax: Decimal | null;
  // App
  noFakturApp: string;
  dppApp: Decimal | null;
  ppnApp: Decimal | null;
  // Difference
  selisihDpp: Decimal;
  selisihPpn: Decimal;
}

function matchHeader(headers: string[], candidates: string[]): number {
  const norm = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  for (const c of candidates) {
    const idx = norm.indexOf(c.toLowerCase().replace(/[^a-z0-9]/g, ""));
    if (idx !== -1) return idx;
  }
  return -1;
}

function parseRows(text: string): string[][] {
  const delimiter = detectDelimiter(text);
  return parseCsv(text, delimiter).filter((row) => row.some((cell) => cell.trim() !== ""));
}

export function parseCoretax(text: string): { rows: CoretaxRow[]; error: string } {
  const lines = parseRows(text);
  if (lines.length < 2) return { rows: [], error: "File kosong atau tidak valid." };
  const headers = lines[0];
  const iNpwp = matchHeader(headers, ["npwppembeli", "npwp"]);
  const iNama = matchHeader(headers, ["namapembeli", "nama"]);
  const iNoFak = matchHeader(headers, ["nofaktur", "faktur", "nomorfaktur"]);
  const iTgl = matchHeader(headers, ["tanggal", "date"]);
  const iDpp = matchHeader(headers, ["dpp"]);
  const iDppNL = matchHeader(headers, ["dppnilailain", "nilailain"]);
  const iPpn = matchHeader(headers, ["ppn"]);
  const iRef = matchHeader(headers, ["referensi", "referens", "reference", "ref"]);
  if (iRef === -1) return { rows: [], error: 'Kolom "Referensi" tidak ditemukan.' };
  if (iDpp === -1) return { rows: [], error: 'Kolom "DPP" tidak ditemukan.' };
  if (iPpn === -1) return { rows: [], error: 'Kolom "PPN" tidak ditemukan.' };

  const rows: CoretaxRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i];
    const ref = (cols[iRef] ?? "").trim();
    if (!ref) continue;
    rows.push({
      npwp: iNpwp !== -1 ? (cols[iNpwp] ?? "").trim() : "",
      nama: iNama !== -1 ? (cols[iNama] ?? "").trim() : "",
      noFaktur: iNoFak !== -1 ? (cols[iNoFak] ?? "").trim() : "",
      tanggal: iTgl !== -1 ? (cols[iTgl] ?? "").trim() : "",
      dpp: parseAmountDecimal(cols[iDpp] ?? ""),
      dppNilaiLain: iDppNL !== -1 ? parseAmountDecimal(cols[iDppNL] ?? "") : new Decimal(0),
      ppn: parseAmountDecimal(cols[iPpn] ?? ""),
      referensi: ref,
    });
  }
  return { rows, error: "" };
}

export function parseApp(text: string): { rows: AppRow[]; error: string } {
  const lines = parseRows(text);
  if (lines.length < 2) return { rows: [], error: "File kosong atau tidak valid." };
  const headers = lines[0];
  const iNoFak = matchHeader(headers, ["nofakturaplikasi", "nofakturapp", "nofaktur", "faktur", "nomorfaktur"]);
  const iRef = matchHeader(headers, ["referensi", "referens", "reference", "ref"]);
  const iDpp = matchHeader(headers, ["dpp"]);
  const iPpn = matchHeader(headers, ["ppn"]);
  if (iRef === -1) return { rows: [], error: 'Kolom "Referensi" tidak ditemukan.' };
  if (iDpp === -1) return { rows: [], error: 'Kolom "DPP" tidak ditemukan.' };
  if (iPpn === -1) return { rows: [], error: 'Kolom "PPN" tidak ditemukan.' };

  const rows: AppRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i];
    const ref = (cols[iRef] ?? "").trim();
    if (!ref) continue;
    rows.push({
      noFakturApp: iNoFak !== -1 ? (cols[iNoFak] ?? "").trim() : "",
      referensi: ref,
      dpp: parseAmountDecimal(cols[iDpp] ?? ""),
      ppn: parseAmountDecimal(cols[iPpn] ?? ""),
    });
  }
  return { rows, error: "" };
}

export function reconcile(ct: CoretaxRow[], app: AppRow[]): RekonRow[] {
  const ctMap = new Map<
    string,
    {
      dpp: Decimal;
      ppn: Decimal;
      dppNL: Decimal;
      npwps: Set<string>;
      namas: Set<string>;
      noFakturs: Set<string>;
      tanggals: Set<string>;
    }
  >();
  for (const r of ct) {
    let e = ctMap.get(r.referensi);
    if (!e) {
      e = {
        dpp: new Decimal(0),
        ppn: new Decimal(0),
        dppNL: new Decimal(0),
        npwps: new Set(),
        namas: new Set(),
        noFakturs: new Set(),
        tanggals: new Set(),
      };
      ctMap.set(r.referensi, e);
    }
    e.dpp = e.dpp.plus(r.dpp);
    e.ppn = e.ppn.plus(r.ppn);
    e.dppNL = e.dppNL.plus(r.dppNilaiLain);
    if (r.npwp) e.npwps.add(r.npwp);
    if (r.nama) e.namas.add(r.nama);
    if (r.noFaktur) e.noFakturs.add(r.noFaktur);
    if (r.tanggal) e.tanggals.add(r.tanggal);
  }

  const appMap = new Map<string, { dpp: Decimal; ppn: Decimal; noFakturs: Set<string> }>();
  for (const r of app) {
    let e = appMap.get(r.referensi);
    if (!e) {
      e = { dpp: new Decimal(0), ppn: new Decimal(0), noFakturs: new Set() };
      appMap.set(r.referensi, e);
    }
    e.dpp = e.dpp.plus(r.dpp);
    e.ppn = e.ppn.plus(r.ppn);
    if (r.noFakturApp) e.noFakturs.add(r.noFakturApp);
  }

  const allKeys = new Set([...ctMap.keys(), ...appMap.keys()]);
  const rows: RekonRow[] = [];
  for (const key of allKeys) {
    const ctVal = ctMap.get(key);
    const appVal = appMap.get(key);

    rows.push({
      referensi: key,
      npwp: Array.from(ctVal?.npwps || []).join(", "),
      nama: Array.from(ctVal?.namas || []).join(", "),
      noFaktur: Array.from(ctVal?.noFakturs || []).join(", "),
      tanggal: Array.from(ctVal?.tanggals || []).join(", "),
      dppCoretax: ctVal?.dpp ?? null,
      dppNilaiLainCoretax: ctVal?.dppNL ?? null,
      ppnCoretax: ctVal?.ppn ?? null,

      noFakturApp: Array.from(appVal?.noFakturs || []).join(", "),
      dppApp: appVal?.dpp ?? null,
      ppnApp: appVal?.ppn ?? null,

      selisihDpp: (ctVal?.dpp ?? new Decimal(0)).minus(appVal?.dpp ?? new Decimal(0)),
      selisihPpn: (ctVal?.ppn ?? new Decimal(0)).minus(appVal?.ppn ?? new Decimal(0)),
    });
  }
  rows.sort((a, b) => a.referensi.localeCompare(b.referensi));
  return rows;
}

export function isDiffRow(row: RekonRow): boolean {
  return !row.selisihDpp.isZero() || !row.selisihPpn.isZero();
}

export async function spreadsheetToCsv(data: ArrayBuffer): Promise<string> {
  const workbook = XLSX.read(data, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return "";
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return "";
  return XLSX.utils.sheet_to_csv(sheet);
}
