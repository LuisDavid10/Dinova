import test from 'node:test';
import assert from 'node:assert/strict';
import { apartar, conCambio, proyeccionDeuda } from '../js/logica.js';

test('apartar en la misma cuenta baja el disponible sin perder dinero, y se puede deshacer', () => {
  const c = { saldo: 1000 }, x = apartar('a', 'misma', 150).a;
  assert.deepEqual(conCambio(c, x), { saldo: 850, apartado: 150 });
  assert.deepEqual(conCambio(conCambio(c, x), x, -1), { saldo: 1000, apartado: 0 });
  assert.deepEqual(apartar('a', 'b', 5), { a: { saldo: -5, apartado: 0 }, b: { saldo: 0, apartado: 5 } });
  assert.deepEqual(apartar('', '', 5), {});
});
test('estima cuándo termina una deuda', () => {
  const d = { monto: 10000, abonado: 2000, abonos: [{ fecha: '2027-01-01', monto: 2000 }], fechaLimite: '2027-04' };
  const p = proyeccionDeuda(d, 2000, '2027-01-02');
  assert.equal(p.meses, 4); assert.equal(p.fecha, '2027-05'); assert.equal(p.necesario, 2666.67);
  assert.equal(proyeccionDeuda({ monto: 100, abonado: 0 }, 0, '2027-01-02').fecha, null);
});
test('gastos, ingresos y traspasos mueven saldos; editar y borrar lo deshacen', async () => {
  const { efectoMov } = await import('../js/logica.js');
  const g = { tipo: 'gasto', monto: 100, cuenta: 'k' };
  assert.equal(efectoMov(g).k.saldo, -100);
  assert.equal(efectoMov({ ...g, monto: 130 }, g).k.saldo, -30);
  assert.equal(efectoMov(null, g).k.saldo, 100);
  const t = efectoMov({ tipo: 'traspaso', monto: 500, cuenta: 'b', destino: 'k' });
  assert.deepEqual([t.b.saldo, t.k.saldo], [-500, 500]);
});
