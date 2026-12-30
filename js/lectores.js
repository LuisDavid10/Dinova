// Todo se lee en el dispositivo: ningún archivo sale a terceros.
const num = s => Number(String(s ?? '').replace(/[$,\s]/g, '')) || 0;

export function leerTicket(texto) {
  const lineas = texto.split(/\n/).map(l => l.trim()).filter(Boolean);
  const montos = l => [...l.matchAll(/\d{1,3}(?:,\d{3})+\.\d{2}|\d+\.\d{2}/g)].map(m => num(m[0]));
  let monto = 0;
  for (const l of lineas) if (/\b(total|importe a pagar)\b/i.test(l) && !/sub\s*-?total|total de art|ahorr/i.test(l)) { const m = montos(l); if (m.length) monto = m.at(-1); }
  const dudoso = !monto;
  if (!monto) monto = Math.max(0, ...lineas.flatMap(montos));
  let fecha = '';
  const iso = texto.match(/\b(20\d\d)-(\d\d)-(\d\d)\b/), mx = texto.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d\d|\d\d)\b/);
  if (iso) fecha = `${iso[1]}-${iso[2]}-${iso[3]}`;
  else if (mx && +mx[2] >= 1 && +mx[2] <= 12 && +mx[1] >= 1 && +mx[1] <= 31) fecha = `${mx[3].length === 2 ? '20'+mx[3] : mx[3]}-${mx[2].padStart(2,'0')}-${mx[1].padStart(2,'0')}`;
  return { monto, fecha, nota: (lineas[0] || '').slice(0, 60), dudoso };
}

export function leerXML(texto) {
  const doc = new DOMParser().parseFromString(texto, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('El XML está dañado.');
  const el = (n, base = doc) => base.getElementsByTagNameNS('*', n)[0];
  const c = el('Comprobante');
  if (!c) throw new Error('No es un CFDI.');
  const a = (e, k) => e?.getAttribute(k) ?? '';
  const uuid = a(el('TimbreFiscalDigital'), 'UUID').toUpperCase();
  const emisor = a(el('Emisor'), 'Nombre');
  const nom = el('Nomina');
  if (a(c,'TipoDeComprobante') === 'N' && nom) {
    const per = el('Percepciones', nom), ded = el('Deducciones', nom);
    const isr = ded ? [...ded.getElementsByTagNameNS('*','Deduccion')].filter(d => a(d,'TipoDeduccion') === '002').reduce((s,d) => s + num(a(d,'Importe')), 0) : 0;
    return { tipo: 'ingreso', origen: 'nomina', categoria: 'Trabajo', monto: num(a(c,'Total')), fecha: a(nom,'FechaPago') || a(c,'Fecha').slice(0,10), nota: 'Nómina ' + emisor, uuid, gravado: num(a(per,'TotalGravado')), isr };
  }
  if (a(c,'TipoDeComprobante') !== 'I') throw new Error('Solo leo nóminas y facturas de ingreso.');
  return { tipo: 'gasto', categoria: 'Otro', monto: num(a(c,'Total')), fecha: a(c,'Fecha').slice(0,10), nota: emisor, uuid };
}

async function ocr(imagen, avisar) {
  if (!window.Tesseract) await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'vendor/tesseract/tesseract.min.js'; s.onload = ok; s.onerror = mal; document.head.append(s); });
  const abs = p => new URL(p, location.href).href;
  const w = await Tesseract.createWorker('spa', 1, {
    workerPath: abs('vendor/tesseract/worker.min.js'), corePath: abs('vendor/tesseract'), langPath: abs('vendor/tessdata'),
    logger: m => m.status === 'recognizing text' && avisar(`Leyendo ${Math.round(m.progress*100)}%`),
  });
  try { return (await w.recognize(imagen)).data.text; } finally { await w.terminate(); }
}

async function leerPDF(archivo, avisar) {
  const pdfjs = await import('../vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  const pdf = await pdfjs.getDocument({ data: await archivo.arrayBuffer() }).promise;
  let texto = '';
  for (let i = 1; i <= Math.min(pdf.numPages, 3); i++) {
    const items = (await (await pdf.getPage(i)).getTextContent()).items;
    let y = null;
    for (const it of items) { const ny = Math.round(it.transform[5]); texto += (y !== null && Math.abs(ny-y) > 3 ? '\n' : ' ') + it.str; y = ny; }
    texto += '\n';
  }
  if (texto.trim().length > 20) return texto;
  const p = await pdf.getPage(1), v = p.getViewport({ scale: 2 }), cv = document.createElement('canvas'); // PDF escaneado
  cv.width = v.width; cv.height = v.height;
  await p.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise;
  return ocr(cv, avisar);
}

export async function leerArchivo(f, avisar = () => {}) {
  if (/\.xml$/i.test(f.name) || f.type.includes('xml')) return leerXML(await f.text());
  const texto = /\.pdf$/i.test(f.name) || f.type === 'application/pdf' ? await leerPDF(f, avisar) : await ocr(f, avisar);
  return { tipo: 'gasto', categoria: 'Compras', ...leerTicket(texto) };
}
