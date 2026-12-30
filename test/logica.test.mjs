import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logica.js';
import { isrAnual, simular, TABLAS } from '../js/sat.js';
import { leerTicket } from '../js/lectores.js';

test('reembolsos y traspasos no son ingreso', () => {
  const r = L.resumenMes([{fecha:'2027-01-01',monto:100,tipo:'ingreso'},{fecha:'2027-01-02',monto:50,tipo:'reembolso'},{fecha:'2027-01-02',monto:40,tipo:'traspaso'},{fecha:'2027-01-03',monto:30,tipo:'gasto',categoria:'Comida'}], '2027-01');
  assert.deepEqual([r.recibido, r.gastado, r.disponible], [100,30,70]);
});
test('rendimiento respeta tope y fin de promo', () => {
  assert.equal(L.rendimiento({tasa:10,tope:1000}, 2000, 365), 100);
  assert.equal(L.rendimiento({tasa:10,finPromo:'2027-01-01',tasaDespues:0}, 1000, 365, '2027-01-01'), 0);
});
test('deudas, metas y pagos', () => {
  assert.deepEqual(L.totalesDeudas([{sentido:'debo',monto:100,abonado:30}]), {me_deben:0,debo:70});
  assert.equal(L.proyeccionMeta({objetivo:1000,ahorrado:0,mensual:300}, '2026-11-15').fecha, '2027-03');
  assert.equal(L.estadoPago({semana:1}, '2027-01-05'), 'toca esta semana');
  assert.equal(L.estadoPago({semana:1}, '2027-01-09'), 'atrasado');
  assert.equal(L.estadoPago({semana:1,pagadoMes:'2027-01'}, '2027-01-09'), 'pagado');
});
test('tarifa anual 2026 coincide en los cortes', () => {
  const t = TABLAS[2026].anual;
  assert.equal(isrAnual(0, t), 0);
  assert.equal(isrAnual(10135.12, t), 194.59);
  assert.equal(isrAnual(100000, t), 6572.16);
});
test('simulador A y B', () => {
  const s = simular({gravado:100000, retenido:7000, chambitas:40000});
  assert.equal(s.a.isrChambitas, 400);
  assert.equal(s.a.saldo, -27.84);
  assert.ok(s.b.saldo > s.a.saldo);
});
test('total del ticket, no el subtotal', () => {
  const t = leerTicket('TIENDA X\n05/01/2027\nSUBTOTAL 100.00\nIVA 16.00\nTOTAL $1,116.00\nEFECTIVO 1,200.00');
  assert.deepEqual([t.monto, t.fecha, t.dudoso], [1116, '2027-01-05', false]);
});
