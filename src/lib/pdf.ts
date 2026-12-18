// Polyfill for browser APIs missing in Node.js SSR — must run before any dynamic import of pdfjs-dist
if (typeof DOMMatrix === "undefined") {
  (globalThis as any).DOMMatrix = class DOMMatrix {
    a = 1;
    b = 0;
    c = 0;
    d = 1;
    e = 0;
    f = 0;
    constructor(init?: string) {
      if (init) {
        const m = init.replace("matrix(", "").replace(")", "").split(",");
        if (m.length === 6) {
          this.a = +m[0];
          this.b = +m[1];
          this.c = +m[2];
          this.d = +m[3];
          this.e = +m[4];
          this.f = +m[5];
        }
      }
    }
    multiply(other: any) {
      return this;
    }
    translate(tx: number, ty: number) {
      this.e = tx;
      this.f = ty;
      return this;
    }
    scale(sx: number, sy?: number) {
      this.a = sx;
      this.d = sy ?? sx;
      return this;
    }
  };
}

if (typeof btoa === "undefined") {
  (globalThis as any).btoa = (str: string) => Buffer.from(str, "binary").toString("base64");
}
if (typeof atob === "undefined") {
  (globalThis as any).atob = (str: string) => Buffer.from(str, "base64").toString("binary");
}

// Lazy-load pdfjs-dist only on the client — avoids SSR crash from missing browser APIs
let _pdfjs: typeof import("pdfjs-dist") | null = null;
async function getPdfjs() {
  if (!_pdfjs) {
    _pdfjs = await import("pdfjs-dist");
    if (typeof window !== "undefined" || typeof self !== "undefined") {
      _pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    }
  }
  return _pdfjs;
}

export const extractPdfTextLocal = async (file: File): Promise<string> => {
  const pdfjsLib = await getPdfjs();
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let fullText = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = (content.items as { str: string }[]).map((item) => item.str);
    fullText += strings.join("\n") + "\n";
  }
  return fullText;
};

export type PdfKind = "faktur" | "bppu";

export const detectPdfKind = (text: string): PdfKind | null => {
  if (text.includes("Kode dan Nomor Seri Faktur Pajak")) return "faktur";
  if (text.includes("PEMUNGUTAN")) return "bppu";
  return null;
};
