// Cálculos puros (sin pantalla ni red) para poder probarlos con node:test.
export const CATEGORIAS = ['Comida','Gasolina','Carro','Salidas','Compras','Salud','Casa','Trabajo','Ahorro','Otro'];
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
export const hoy = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

export function resumenMes(movs, mes) {
  const r = { recibido: 0, gastado: 0, disponible: 0, categorias: {} };
  for (const m of movs) {
    if (!m.fecha?.startsWith(mes)) continue;
    const n = Number(m.monto) || 0;
    if (m.tipo === 'ingreso') r.recibido += n;
    else if (m.tipo === 'gasto') { r.gastado += n; r.categorias[m.categoria] = r2((r.categorias[m.categoria] || 0) + n); }
    // traspaso y reembolso no son ingreso ni gasto
  }
  r.recibido = r2(r.recibido); r.gastado = r2(r.gastado); r.disponible = r2(r.recibido - r.gastado);
  return r;
}

export const pendiente = d => Math.max(0, r2((Number(d.monto)||0) - (Number(d.abonado)||0)));
export function totalesDeudas(deudas) {
  const t = { me_deben: 0, debo: 0 };
  for (const d of deudas) t[d.sentido] = r2(t[d.sentido] + pendiente(d));
  return t;
}

// Interés simple estimado, antes de impuestos. Respeta tope y fin de promoción.
export function rendimiento(c, monto, dias, desde = hoy()) {
  const tope = Number(c.tope) || Infinity;
  const dentro = Math.min(monto, tope), fuera = Math.max(0, monto - tope);
  let diasPromo = dias;
  if (c.finPromo) diasPromo = Math.max(0, Math.min(dias, Math.round((Date.parse(c.finPromo) - Date.parse(desde)) / 864e5)));
  const tasa = Number(c.tasa) || 0, despues = Number(c.tasaDespues) || 0, exc = Number(c.tasaExcedente) || 0;
  return r2((dentro * (tasa * diasPromo + despues * (dias - diasPromo)) + fuera * exc * dias) / 100 / 365);
}

export function proyeccionMeta(meta, desde = hoy()) {
  const falta = Math.max(0, (Number(meta.objetivo)||0) - (Number(meta.ahorrado)||0));
  const mensual = Number(meta.mensual) || 0;
  const [a, m] = desde.split('-').map(Number);
  const meses = falta === 0 ? 0 : mensual > 0 ? Math.ceil(falta / mensual) : null;
  let fecha = null;
  if (meses !== null) { const t = a * 12 + (m - 1) + meses; fecha = `${Math.floor(t/12)}-${String(t%12+1).padStart(2,'0')}`; }
  let necesario = null;
  if (meta.fechaLimite && falta > 0) {
    const [fa, fm] = meta.fechaLimite.split('-').map(Number);
    necesario = r2(falta / Math.max(1, (fa*12+fm) - (a*12+m)));
  }
  return { falta, meses, fecha, necesario, avance: meta.objetivo > 0 ? Math.min(100, Math.round((Number(meta.ahorrado)||0) / meta.objetivo * 100)) : 0 };
}

// semana 1 = días 1 a 7, semana 2 = 8 a 14, etc.
export function estadoPago(p, fecha = hoy()) {
  if (p.pagadoMes === fecha.slice(0,7)) return 'pagado';
  const dia = Number(fecha.slice(8)), ini = (Number(p.semana||1) - 1) * 7 + 1;
  if (dia > ini + 6) return 'atrasado';
  return dia >= ini ? 'toca esta semana' : 'pendiente';
}
