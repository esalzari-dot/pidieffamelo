// Generatore PDF minimale: una immagine JPEG per pagina, nessuna libreria esterna.
const enc = new TextEncoder();
const n = (v) => +v.toFixed(2);

const A4 = [595.28, 841.89]; // punti tipografici (1/72 di pollice)
const MARGIN = { none: 0, small: 24, large: 56 };

/** Dimensioni della pagina e posizione della foto, in punti. w0/h0 = foto già ruotata. */
export function layout(w0, h0, opt) {
  const m = MARGIN[opt.margin];
  if (opt.size === 'photo') {
    const k = A4[1] / Math.max(w0, h0);
    const w = w0 * k, h = h0 * k;
    return { W: w + 2 * m, H: h + 2 * m, x: m, y: m, w, h };
  }
  const landscape = opt.orient === 'landscape' || (opt.orient === 'auto' && w0 > h0);
  const [W, H] = landscape ? [A4[1], A4[0]] : A4;
  const k = Math.min((W - 2 * m) / w0, (H - 2 * m) / h0);
  const w = w0 * k, h = h0 * k;
  return { W, H, x: (W - w) / 2, y: (H - h) / 2, w, h };
}

/** Aggiunge le pagine una alla volta; finish() restituisce il Blob. */
export class PdfWriter {
  constructor() {
    this.parts = [];
    this.pos = 0;
    this.offsets = []; // offsets[id - 1] = posizione dell'oggetto
    this.pages = [];
    this.nextId = 3; // 1 = catalogo, 2 = elenco pagine
    this.write('%PDF-1.4\n%');
    this.write(new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  }
  write(data) {
    const part = typeof data === 'string' ? enc.encode(data) : data;
    this.parts.push(part);
    this.pos += part.size ?? part.byteLength;
  }
  object(id, dict, stream) {
    this.offsets[id - 1] = this.pos;
    this.write(`${id} 0 obj\n${dict}\n`);
    if (stream) {
      this.write('stream\n');
      this.write(stream);
      this.write('\nendstream\n');
    }
    this.write('endobj\n');
  }
  addPage(jpeg, pxW, pxH, b) {
    const page = this.nextId++, content = this.nextId++, image = this.nextId++;
    const ops = enc.encode(`q ${n(b.w)} 0 0 ${n(b.h)} ${n(b.x)} ${n(b.H - b.y - b.h)} cm /Im0 Do Q`);
    this.object(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(b.W)} ${n(b.H)}] /Resources << /XObject << /Im0 ${image} 0 R >> >> /Contents ${content} 0 R >>`);
    this.object(content, `<< /Length ${ops.length} >>`, ops);
    this.object(image, `<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.size} >>`, jpeg);
    this.pages.push(page);
  }
  finish() {
    this.object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    this.object(2, `<< /Type /Pages /Count ${this.pages.length} /Kids [${this.pages.map((p) => `${p} 0 R`).join(' ')}] >>`);
    const start = this.pos, count = this.offsets.length + 1;
    this.write(`xref\n0 ${count}\n0000000000 65535 f \n`
      + this.offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')
      + `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
    return new Blob(this.parts, { type: 'application/pdf' });
  }
}
