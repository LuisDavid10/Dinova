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

// Efecto en cuentas: { idCuenta: { saldo, apartado } }.
// Apartar: sale del disponible de "de" y queda apartado en "a" ('misma' = la misma cuenta).
export function apartar(de, a, n) {
  const c = {}, sumar = (id, k, v) => { c[id] ??= { saldo: 0, apartado: 0 }; c[id][k] = r2(c[id][k] + v); };
  if (de) sumar(de, 'saldo', -n);
  const destino = a === 'misma' ? de : a;
  if (destino) sumar(destino, 'apartado', n);
  return c;
}
export const conCambio = (cuenta, x, signo = 1) => ({ ...cuenta, saldo: r2((+cuenta.saldo || 0) + signo * x.saldo), apartado: r2((+cuenta.apartado || 0) + signo * x.apartado) });

// Cuándo se termina una deuda. Ritmo: lo acordado al mes o, si no hay, el promedio de los meses con abonos.
export function proyeccionDeuda(d, mensualFijo = 0, desde = hoy()) {
  const falta = pendiente(d), abonos = d.abonos ?? [];
  const porMes = {};
  for (const x of abonos) porMes[x.fecha.slice(0,7)] = r2((porMes[x.fecha.slice(0,7)] || 0) + x.monto);
  const montos = Object.values(porMes);
  const promedio = montos.length >= 2 ? r2(montos.reduce((s,n) => s+n, 0) / montos.length) : 0;
  const ritmo = Number(d.mensual) || Number(mensualFijo) || promedio;
  const [a, m] = desde.split('-').map(Number), actual = a*12 + m - 1;
  const primero = porMes[desde.slice(0,7)] ? 1 : 0; // si este mes ya se pagó, el siguiente pago es el otro mes
  let meses = null, fecha = null, necesario = null;
  if (falta && ritmo) {
    meses = Math.ceil(falta / ritmo);
    const t = actual + primero + meses - 1;
    fecha = `${Math.floor(t/12)}-${String(t%12+1).padStart(2,'0')}`;
  }
  if (falta && d.fechaLimite) {
    const [fa, fm] = d.fechaLimite.split('-').map(Number);
    necesario = r2(falta / Math.max(1, (fa*12+fm-1) - (actual+primero) + 1));
  }
  return { falta, ritmo, meses, fecha, necesario };
}

// Cómo mueve un movimiento los saldos; con "antes" primero se deshace lo anterior (editar o borrar).
export function efectoMov(nuevo, antes) {
  const c = {};
  const aplicar = (m, signo) => {
    if (!m) return;
    const n = (Number(m.monto) || 0) * signo;
    const sumar = (id, v) => { if (!id) return; c[id] ??= { saldo: 0, apartado: 0 }; c[id].saldo = r2(c[id].saldo + v); };
    sumar(m.cuenta, m.tipo === 'ingreso' || m.tipo === 'reembolso' ? n : -n);
    if (m.tipo === 'traspaso') sumar(m.destino, n);
  };
  aplicar(antes, -1); aplicar(nuevo, 1);
  return c;
}
export const esEfectivo = c => !!c.efectivo || /cartera|efectivo/i.test(c.nombre ?? '');
