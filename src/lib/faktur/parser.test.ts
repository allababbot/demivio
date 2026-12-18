import { describe, it, expect, vi } from 'vitest';
import { parseFakturText, hasFakturContent } from './parser';

// Mock pdfjs-dist since it fails in Node environment during Vitest
vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: vi.fn(),
  version: 'mock',
}));

const makeFakturText = (opts: {
  penjualAlamatLines: string[];
  barangNameLines?: string[];
} = { penjualAlamatLines: ['Alamat : Jl. Merdeka No. 1, Jakarta'] }) => `
Kode dan Nomor Seri Faktur Pajak: 010.000-26.12345678
(Referensi: REF-001)
Pengusaha Kena Pajak:
Nama : PT Penjual Sejahtera
${opts.penjualAlamatLines.join('\n')}
NPWP : 01.234.567.8-901.000
Pembeli Barang Kena Pajak/Penerima Jasa Kena Pajak:
Nama : PT Pembeli Makmur
Alamat : Jl. Sudirman Kav. 52-53, Jakarta
NPWP : 02.345.678.9-012.000
NIK : 3174010101800001
Nomor Paspor : -
Identitas Lain : -
Email : pembeli@example.com
No.
Kode
Nama Barang/Jasa
Harga Satuan
Kuantitas
Total Harga Jual
1
ABCD1234
${(opts.barangNameLines ?? ['Jasa Konsultasi Manajemen']).join('\n')}
Rp 10.000.000 x 1 Bulan
10.000.000
Harga Jual / Penggantian / Uang Muka / Termin
10.000.000
Dasar Pengenaan Pajak
10.000.000
Jumlah PPN
1.100.000
Jumlah PPnBM
0
Jakarta, 12 Januari 2026
Ditandatangani secara elektronik
Budi Santoso
`;

describe('Faktur Parser', () => {
  it('penjual alamat satu baris + pembeli lengkap dengan NIK', () => {
    const data = parseFakturText(makeFakturText());

    expect(data.header.nomor_seri).toBe('010.000-26.12345678');
    expect(data.penjual.nama).toBe('PT Penjual Sejahtera');
    expect(data.penjual.alamat).toBe('Jl. Merdeka No. 1, Jakarta');
    expect(data.penjual.npwp).toBe('01.234.567.8-901.000');

    expect(data.pembeli.nama).toBe('PT Pembeli Makmur');
    expect(data.pembeli.alamat).toBe('Jl. Sudirman Kav. 52-53, Jakarta');
    expect(data.pembeli.npwp).toBe('02.345.678.9-012.000');
    expect(data.pembeli.nik).toBe('3174010101800001');
    expect(data.pembeli.nomor_paspor).toBe('-');
    expect(data.pembeli.identitas_lain).toBe('-');
    expect(data.pembeli.email).toBe('pembeli@example.com');

    expect(hasFakturContent(data)).toBe(true);
  });

  it('penjual alamat dua baris (NPWP tetap terbaca benar)', () => {
    const data = parseFakturText(
      makeFakturText({
        penjualAlamatLines: ['Alamat : Jl. Merdeka No. 1,', 'Jakarta Selatan 12110'],
      }),
    );

    expect(data.penjual.alamat).toBe('Jl. Merdeka No. 1, Jakarta Selatan 12110');
    expect(data.penjual.npwp).toBe('01.234.567.8-901.000');
  });

  it('satu barang/jasa nama multi-baris + total DPP/PPN', () => {
    const data = parseFakturText(
      makeFakturText({
        penjualAlamatLines: ['Alamat : Jl. Merdeka No. 1, Jakarta'],
        barangNameLines: ['Jasa Konsultasi Manajemen', 'dan Implementasi Sistem'],
      }),
    );

    expect(data.barang_jasa.length).toBe(1);
    const item = data.barang_jasa[0];
    expect(item.kode).toBe('ABCD1234');
    expect(item.nama).toBe('Jasa Konsultasi Manajemen dan Implementasi Sistem');
    expect(item.harga_jual).toBe('10.000.000');
    expect(item.kuantitas).toBe('1');
    expect(item.satuan).toBe('Bulan');
    expect(item.total_harga_jual).toBe('10.000.000');
    expect(data.dpp).toBe('10.000.000');
    expect(data.ppn).toBe('1.100.000');
  });

  it('tanggal footer "12 Januari 2026"', () => {
    const data = parseFakturText(makeFakturText());

    expect(data.header.tanggal).toBe('12 Januari 2026');
    expect(data.header.penanda_tangan).toBe('Budi Santoso');
  });

  it('hasFakturContent false untuk teks kosong', () => {
    expect(hasFakturContent(parseFakturText(''))).toBe(false);
  });
});
