// SIMULACIÓN. Tarifa anual art. 152 LISR, Anexo 8 RMF 2026 (DOF 28-dic-2025).
export const TABLAS = {
  2026: {
    anual: [[0.01,0,1.92],[10135.12,194.59,6.4],[86022.12,5051.37,10.88],[151176.20,12140.13,16],[175735.67,16069.64,17.92],[210403.70,22282.14,21.36],[424353.98,67981.92,23.52],[668840.15,125485.07,30],[1276925.99,307910.81,32],[1702567.98,444116.23,34],[5107703.93,1601862.46,35]],
    resico: [[300000,1],[600000,1.1],[1000000,1.5],[2500000,2],[3500000,2.5]],
  },
};
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;

export function isrAnual(base, tabla) {
  if (!(base > 0)) return 0;
  const [lim, cuota, tasa] = [...tabla].reverse().find(f => base >= f[0]) ?? tabla[0];
  return r2(cuota + (base - lim) * tasa / 100);
}
export function tasaResico(ingresos, tabla) {
  const f = tabla.find(([hasta]) => ingresos <= hasta);
  return f ? f[1] : null;
}

// Devuelve saldo positivo = a pagar, negativo = a favor.
export function simular(e, t = TABLAS[2026]) {
  const n = k => Math.max(0, Number(e[k]) || 0);
  const gravado = n('gravado'), retenido = n('retenido'), cham = n('chambitas'), gastos = n('gastos'), pers = n('personales');
  const tope = ingresos => Math.min(pers, ingresos * 0.15); // tope general simplificado
  const iva = e.conIva ? r2(cham * 16 / 116) : 0;
  const sinIva = r2(cham - iva);

  const isrSueldo = isrAnual(gravado - tope(gravado), t.anual);
  const tasa = tasaResico(sinIva, t.resico);
  const isrCham = tasa === null ? null : r2(sinIva * tasa / 100);
  const a = isrCham === null ? null : { isrSueldo, isrChambitas: isrCham, saldo: r2(isrSueldo + isrCham - retenido), iva };

  const utilidad = Math.max(0, sinIva - gastos);
  const isr = isrAnual(gravado + utilidad - tope(gravado + utilidad), t.anual);
  const b = { isr, utilidad: r2(utilidad), saldo: r2(isr - retenido), iva };
  return { a, b };
}
