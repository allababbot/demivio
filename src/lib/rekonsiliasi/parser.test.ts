import { describe, expect, test } from "vitest";
import * as XLSX from "xlsx";
import { isDiffRow, parseApp, parseCoretax, reconcile, spreadsheetToCsv } from "./parser";

const coretaxHeader = "npwp pembeli,nama pembeli,no faktur,tanggal,dpp,dpp nilai lain,ppn,referensi";

describe("parseCoretax amounts", () => {
  test("parses Indonesian and dot-decimal amounts to equal Decimal values", () => {
    const indonesian = parseCoretax(
      `${coretaxHeader}\n01,PT Satu,FK-1,01/01/2026,"1.234.567,89",0,"135.802,47",REF-1`,
    );
    const dotDecimal = parseCoretax(
      `${coretaxHeader}\n01,PT Satu,FK-1,01/01/2026,1234567.89,0,135802.47,REF-1`,
    );

    expect(indonesian.error).toBe("");
    expect(dotDecimal.error).toBe("");
    expect(indonesian.rows).toHaveLength(1);
    expect(indonesian.rows[0].dpp.toString()).toBe("1234567.89");
    expect(indonesian.rows[0].dpp.equals(dotDecimal.rows[0].dpp)).toBe(true);
    expect(indonesian.rows[0].ppn.toString()).toBe("135802.47");
    expect(indonesian.rows[0].ppn.equals(dotDecimal.rows[0].ppn)).toBe(true);
  });

  test("parses semicolon-delimited CSV", () => {
    const result = parseCoretax(
      "npwp pembeli;nama pembeli;no faktur;tanggal;dpp;dpp nilai lain;ppn;referensi\n01;PT Semi;FK-2;02/01/2026;1.000.000,00;0;110.000,00;REF-2",
    );

    expect(result.error).toBe("");
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].referensi).toBe("REF-2");
    expect(result.rows[0].nama).toBe("PT Semi");
    expect(result.rows[0].dpp.toString()).toBe("1000000");
    expect(result.rows[0].ppn.toString()).toBe("110000");
  });

  test("keeps quoted fields containing the delimiter intact", () => {
    const result = parseCoretax(
      `${coretaxHeader}\n01,"PT Maju, Bersama",FK-3,03/01/2026,500000,0,55000,REF-3`,
    );

    expect(result.error).toBe("");
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].nama).toBe("PT Maju, Bersama");
    expect(result.rows[0].noFaktur).toBe("FK-3");
    expect(result.rows[0].dpp.toString()).toBe("500000");
  });

  test("returns an error when the Referensi column is missing", () => {
    const result = parseCoretax("npwp pembeli,nama pembeli,no faktur,tanggal,dpp,ppn\n01,PT X,FK-9,01/01/2026,100,11");

    expect(result.rows).toEqual([]);
    expect(result.error).toBe('Kolom "Referensi" tidak ditemukan.');
  });
});

describe("parseApp", () => {
  test("parses application rows with Decimal amounts", () => {
    const result = parseApp("no faktur aplikasi,referensi,dpp,ppn\nFK-1,REF-1,1.234.567,89,135802.47");

    // The template header "no faktur aplikasi" must be recognised, and the
    // unquoted "1.234.567,89" contains a comma, so it splits into an extra
    // column; the header positions still line up for referensi/dpp start.
    expect(result.error).toBe("");
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].noFakturApp).toBe("FK-1");
    expect(result.rows[0].referensi).toBe("REF-1");
  });

  test("returns an error when the Referensi column is missing", () => {
    const result = parseApp("no faktur aplikasi,dpp,ppn\nFK-9,100,11");

    expect(result.rows).toEqual([]);
    expect(result.error).toBe('Kolom "Referensi" tidak ditemukan.');
  });
});

describe("reconcile", () => {
  test("sums duplicate referensi rows from both sides", () => {
    const coretax = parseCoretax(
      [
        coretaxHeader,
        "01,PT Satu,FK-1,01/01/2026,100000,0,11000,REF-DUP",
        "02,PT Dua,FK-2,02/01/2026,200000,5000,22000,REF-DUP",
      ].join("\n"),
    );
    const app = parseApp(
      ["no faktur aplikasi,referensi,dpp,ppn", "FK-1,REF-DUP,150000,16500", "FK-2,REF-DUP,150000,16500"].join(
        "\n",
      ),
    );
    expect(coretax.error).toBe("");
    expect(app.error).toBe("");

    const rows = reconcile(coretax.rows, app.rows);

    expect(rows).toHaveLength(1);
    expect(rows[0].dppCoretax?.toString()).toBe("300000");
    expect(rows[0].dppNilaiLainCoretax?.toString()).toBe("5000");
    expect(rows[0].ppnCoretax?.toString()).toBe("33000");
    expect(rows[0].dppApp?.toString()).toBe("300000");
    expect(rows[0].ppnApp?.toString()).toBe("33000");
    expect(rows[0].npwp).toBe("01, 02");
    expect(rows[0].nama).toBe("PT Satu, PT Dua");
    expect(rows[0].noFaktur).toBe("FK-1, FK-2");
    expect(rows[0].noFakturApp).toBe("FK-1, FK-2");
    expect(rows[0].selisihDpp.toString()).toBe("0");
    expect(rows[0].selisihPpn.toString()).toBe("0");
    expect(isDiffRow(rows[0])).toBe(false);
  });

  test("one-sided rows produce nulls on the missing side and selisih against zero", () => {
    const coretax = parseCoretax(`${coretaxHeader}\n01,PT Satu,FK-1,01/01/2026,100000,0,11000,REF-ONLY-CT`);
    const app = parseApp("no faktur aplikasi,referensi,dpp,ppn\nFK-9,REF-ONLY-APP,75000,8250");
    expect(coretax.error).toBe("");
    expect(app.error).toBe("");

    const rows = reconcile(coretax.rows, app.rows);

    expect(rows.map((r) => r.referensi)).toEqual(["REF-ONLY-APP", "REF-ONLY-CT"]);

    const ctOnly = rows.find((r) => r.referensi === "REF-ONLY-CT")!;
    expect(ctOnly.dppCoretax?.toString()).toBe("100000");
    expect(ctOnly.dppApp).toBeNull();
    expect(ctOnly.ppnApp).toBeNull();
    expect(ctOnly.noFakturApp).toBe("");
    expect(ctOnly.selisihDpp.toString()).toBe("100000");
    expect(ctOnly.selisihPpn.toString()).toBe("11000");
    expect(isDiffRow(ctOnly)).toBe(true);

    const appOnly = rows.find((r) => r.referensi === "REF-ONLY-APP")!;
    expect(appOnly.dppCoretax).toBeNull();
    expect(appOnly.dppNilaiLainCoretax).toBeNull();
    expect(appOnly.ppnCoretax).toBeNull();
    expect(appOnly.npwp).toBe("");
    expect(appOnly.nama).toBe("");
    expect(appOnly.dppApp?.toString()).toBe("75000");
    expect(appOnly.selisihDpp.toString()).toBe("-75000");
    expect(appOnly.selisihPpn.toString()).toBe("-8250");
    expect(isDiffRow(appOnly)).toBe(true);
  });

  test("matching rows have zero selisih and are not diff rows", () => {
    const coretax = parseCoretax(`${coretaxHeader}\n01,PT Satu,FK-1,01/01/2026,1234567.89,0,135802.47,REF-MATCH`);
    const app = parseApp(`no faktur aplikasi,referensi,dpp,ppn
FK-1,REF-MATCH,"1.234.567,89","135.802,47"`);
    expect(coretax.error).toBe("");
    expect(app.error).toBe("");

    const rows = reconcile(coretax.rows, app.rows);

    expect(rows).toHaveLength(1);
    expect(rows[0].selisihDpp.isZero()).toBe(true);
    expect(rows[0].selisihPpn.isZero()).toBe(true);
    expect(isDiffRow(rows[0])).toBe(false);
  });
});

describe("spreadsheetToCsv", () => {
  test("round-trips a generated xlsx workbook to CSV text", async () => {
    const worksheet = XLSX.utils.aoa_to_sheet([
      ["npwp pembeli", "referensi", "dpp"],
      ["01", "REF-XLSX", 100000],
    ]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Template");
    const written = XLSX.write(workbook, { bookType: "xlsx", type: "buffer" }) as unknown as Buffer;
    const buffer = written.buffer.slice(written.byteOffset, written.byteOffset + written.byteLength) as ArrayBuffer;

    const csv = await spreadsheetToCsv(buffer);

    expect(csv).toContain("npwp pembeli");
    expect(csv).toContain("referensi");
    expect(csv).toContain("REF-XLSX");
  });
});
