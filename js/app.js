// Pantalla: pinta el estado y manda los cambios al almacén.
import * as L from './logica.js';
import { TABLAS, simular } from './sat.js';
import { vistaRetos, calculo, miLado, juntado } from './reto.js';
import { leerArchivo } from './lectores.js';
import { pantallaAcceso, pantallaVerificar } from './acceso.js';
import { COLECCIONES, nuevoId, almacenDemo, iniciarFirebase } from './datos.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const $$ = n => (Number(n)||0).toLocaleString('es-MX', { style:'currency', currency:'MXN' });
const demo = new URLSearchParams(location.search).has('demo');
let datos, almacen, vista = 'inicio', mes = L.hoy().slice(0,7), satForm = null;
const VISTAS = { inicio:['🏠','Inicio'], movimientos:['🧾','Gastos'], cuentas:['💳','Cuentas'], deudas:['🤝','Deudas'], metas:['🎯','Metas'], sat:['📊','SAT'] };
const COLORES = ['#7fd0ff','#4d6bff','#b18cff','#6ee7b7','#ffd166','#ff8d8d','#f78fd0','#5eead4','#c7d2e0','#ff9f5a'];
let nombre = '', deudaAbierta = null, retoAbierto = null, retoLado = null, sesion = null;

const boton = (accion, col, id, texto, clase='') => `<button class="${clase}" data-accion="${accion}" data-col="${col}" data-id="${esc(id)}">${texto}</button>`;
const lista = (items, fn, vacio) => items.length ? items.map(fn).join('') : `<p class="suave">${vacio}</p>`;

const pintar = {
  inicio() {
    const r = L.resumenMes(datos.movimientos, mes), t = L.totalesDeudas(datos.deudas);
    const cats = Object.entries(r.categorias).sort((a,b)=>b[1]-a[1]);
    let acum = 0;
    const tramos = cats.map(([,v],i) => { const a = acum; acum += v / r.gastado * 100; return `${COLORES[i%10]} ${a}% ${acum}%`; });
    return `<p>¡Hola${miNombre() ? ', ' + esc(miNombre()) : ''}! 👋</p><label>Mes<input type="month" id="mes" value="${mes}"></label>
    ${tengo()}<div class="saldo"><small>Balance del mes (recibido − gastado)</small><strong>${$$(r.disponible)}</strong><div class="fila"><div><small>⬆ Recibido</small><b>${$$(r.recibido)}</b></div><div><small>⬇ Gastado</small><b>${$$(r.gastado)}</b></div></div></div>
    <div class="tarjeta fila"><span>Me deben <b class="bien">${$$(t.me_deben)}</b></span><span>Debo <b class="mal">${$$(t.debo)}</b></span></div>
    <h2>¿En qué se va?</h2>${cats.length ? `<div class="tarjeta"><div class="dona" style="background:conic-gradient(${tramos.join()})"></div>${cats.map(([c,v],i) => `<div class="fila"><span><i class="punto" style="background:${COLORES[i%10]}"></i>${esc(c)}</span><b>${$$(v)}</b></div>`).join('')}</div>` : '<p class="suave">Sin gastos este mes. Toca + para registrar el primero.</p>'}
    <h2>Pagos y cobros fijos</h2>${lista(datos.recurrentes, p => { const e = L.estadoPago(p), cobro = p.clase === 'cobro', listo = e === 'pagado';
      const texto = listo ? `✅ ${cobro ? 'Recibido' : 'Pagado'}${p.pagadoFecha ? ' el ' + p.pagadoFecha : ''}` : `Semana ${p.semana} · ${cobro && e === 'pendiente' ? 'por recibir' : e}`;
      return `<div class="tarjeta fila"><div><b>${esc(p.nombre)}</b> ${$$(p.monto)}<br><small class="${e==='atrasado'?'mal':''}">${esc(texto)}</small></div><div>${listo?'':boton('pagar','recurrentes',p.id,cobro?'Ya lo recibí':'Ya lo pagué','principal')} ${boton('editar','recurrentes',p.id,'Editar')}</div></div>`; }, 'Agrega tu sueldo, renta, internet o carro.')}
    ${boton('nuevo','recurrentes','','Agregar pago o cobro fijo')}
    <h2>Respaldo</h2><button data-accion="exportar">Exportar</button> <label>Importar respaldo<input type="file" id="importar" accept=".json"></label>`;
  },
  movimientos() {
    const ms = datos.movimientos.filter(m => m.fecha.startsWith(mes)).sort((a,b) => b.fecha.localeCompare(a.fecha));
    return `<label>Mes<input type="month" id="mes" value="${mes}"></label>` + lista(ms, m => `<div class="tarjeta fila"><div><b class="${m.tipo==='ingreso'?'bien':m.tipo==='gasto'?'mal':''}">${$$(m.monto)}</b> ${esc(m.categoria)}<br><small>${esc(m.fecha)} · ${esc(m.tipo)}${nombreCuenta(m.cuenta) ? ' · ' + esc(nombreCuenta(m.cuenta)) : ''}${m.tipo==='traspaso' && nombreCuenta(m.destino) ? ' → ' + esc(nombreCuenta(m.destino)) : ''} · ${esc(m.nota)}</small></div>${boton('editar','movimientos',m.id,'Editar')}</div>`, 'Nada registrado este mes.');
  },
  cuentas() {
    const total = k => datos.cuentas.reduce((s,c) => s + (+c[k]||0), 0);
    const resumen = datos.cuentas.length ? `<div class="tarjeta fila"><span>Puedo usar<br><b class="bien">${$$(total('saldo'))}</b></span><span>Apartado<br><b>${$$(total('apartado'))}</b></span></div>` : '';
    const falta = datos.cuentas.some(L.esEfectivo) ? '' : '<button class="principal" data-accion="cartera">💵 Agregar mi cartera (efectivo)</button>';
    return resumen + falta + lista(datos.cuentas, c => `<div class="tarjeta"><div class="fila"><b>${esc(c.nombre)}</b>${boton('editar','cuentas',c.id,'Editar')}</div><b class="${c.saldo<0?'mal':''}">${$$(c.saldo)}</b> disponible${+c.apartado?` · 🔒 ${$$(c.apartado)} apartado`:''}${L.esEfectivo(c) ? '<br><small>💵 Efectivo</small>' : `<br>al ${esc(c.tasa)}% ${c.tope?'hasta '+$$(c.tope):''}<br><small>Estimado 30 días: ${$$(L.rendimiento(c, (+c.saldo||0) + (+c.apartado||0), 30))} antes de impuestos${c.finPromo?` · promo hasta ${esc(c.finPromo)}${c.finPromo<L.hoy()?' (VENCIDA)':''}`:''}<br>${esc(c.condiciones)}</small>`}</div>`, 'Agrega tus cuentas.') +
    boton('nuevo','cuentas','','Agregar cuenta','principal') +
    `<h2>¿Dónde me conviene?</h2><div class="tarjeta"><label>Monto<input id="cmp-monto" type="number" value="10000"></label><label>Días<input id="cmp-dias" type="number" value="90"></label><div id="cmp"></div></div>`;
  },
  deudas() {
    const una = datos.deudas.find(d => d.id === deudaAbierta);
    if (una) return detalleDeuda(una);
    const g = s => datos.deudas.filter(d => d.sentido === s).sort((a,b) => L.pendiente(b) - L.pendiente(a));
    const card = d => { const p = proyectar(d); return `<div class="tarjeta" data-ver="${esc(d.id)}"><div class="fila"><b>${esc(d.persona)}</b><b>${p.falta?$$(p.falta):'Liquidada'}</b></div><small>${esc(d.concepto)} · abonado ${$$(d.abonado)} de ${$$(d.monto)}${p.fecha?` · terminas en ${mesLargo(p.fecha)}`:''}</small><progress max="${+d.monto||1}" value="${+d.abonado||0}"></progress><div>${p.falta?boton('abonar','deudas',d.id,'Abonar','principal'):''} ${boton('ver','deudas',d.id,'Ver historial')} ${boton('editar','deudas',d.id,'Editar')}</div></div>`; };
    return `<h2>Me deben</h2>${lista(g('me_deben'),card,'Nadie te debe.')}<h2>Debo</h2>${lista(g('debo'),card,'No debes nada.')}${boton('nuevo','deudas','','Agregar deuda o préstamo','principal')}<p class="suave">Las compras que haces para otros van aquí, no en tus gastos.</p>`;
  },
  metas() {
    const retos = vistaRetos(datos.retos, almacen?.correo ?? 'yo@demo.mx', retoAbierto, retoLado);
    if (datos.retos.some(r => r.id === retoAbierto)) return retos;
    return consejo() + lista(datos.metas, m => { const p = L.proyeccionMeta(m); return `<div class="tarjeta"><div class="fila"><b>${esc(m.nombre)}</b>${boton('editar','metas',m.id,'Editar')}</div><progress max="100" value="${p.avance}"></progress><small>${$$(m.ahorrado)} de ${$$(m.objetivo)} · ${p.falta===0?'¡Lograda!':p.fecha?`llegas hacia ${p.fecha}`:'pon un ahorro mensual'}${p.necesario?` · para ${esc(m.fechaLimite)} necesitas ${$$(p.necesario)}/mes`:''}</small>${(m.aportes??[]).slice(-3).reverse().map(x => `<br><small>✅ ${esc(x.fecha)} · ${$$(x.monto)} · ${esc(x.donde)}</small>`).join('')}<div>${boton('aportar','metas',m.id,'Aportar','principal')} ${(m.aportes??[]).some(x => x.de === undefined) ? boton('descontar','metas',m.id,'Descontar de mi cuenta') : ''}</div></div>`; }, 'Crea tus metas: carro, boda, casa.') + boton('nuevo','metas','','Agregar meta','principal') + retos;
  },
  perfil() {
    return `<h2>Mi perfil</h2><div class="tarjeta"><label>Mi nombre<input id="mi-nombre" maxlength="40" value="${esc(miNombre())}"></label><small>${esc(sesion?.u.email ?? 'Modo demo')}</small></div>
    <div class="tarjeta"><p>${datos.movimientos.length} movimientos · ${datos.metas.length} metas · ${datos.retos.length} retos</p><button data-accion="exportar">Exportar respaldo</button> ${sesion ? '<button data-accion="clave">Cambiar contraseña</button> <button data-accion="salir" class="mal">Cerrar sesión</button>' : ''}</div>
    <p class="suave">DINOVA versión 1.2</p>`;
  },
  sat() {
    const anios = datos.movimientos.filter(m => m.tipo==='ingreso');
    const suma = (anio, f, k='monto') => anios.filter(m => m.fecha.startsWith(anio) && f(m)).reduce((s,m) => s + (+m[k]||0), 0);
    if (!satForm?.listo) { const a = satForm?.anio ?? L.hoy().slice(0,4); satForm = { listo:true, anio:a, gravado:suma(a,m=>m.origen==='nomina','gravado'), retenido:suma(a,m=>m.origen==='nomina','isr'), chambitas:suma(a,m=>m.origen==='chambita'), gastos:0, personales:0, conIva:false }; }
    const propia = datos.ajustes.find(x => x.id === 'sat-'+satForm.anio);
    const tabla = propia ? JSON.parse(propia.json) : TABLAS[satForm.anio] ?? TABLAS[2026];
    const s = simular(satForm, tabla);
    const res = v => `<b class="${v>0?'mal':'bien'}">${v>0?'A pagar':'A favor'} ${$$(Math.abs(v))}</b>`;
    const campo = (k, t) => `<label>${t}<input type="number" step="0.01" data-sat="${k}" value="${satForm[k]}"></label>`;
    return `<div class="tarjeta"><b>Simulación, no es tu declaración.</b><br><small>Confírmala con un contador. No calcula exenciones, subsidio al empleo, pagos provisionales ni acreditamiento de IVA.</small></div>
    <label>Año fiscal<input type="number" data-sat="anio" value="${satForm.anio}"></label>
    ${TABLAS[satForm.anio]||propia?'':'<p class="mal">No tengo tabla de ese año: uso la de 2026. Edítala abajo.</p>'}
    ${campo('gravado','Sueldo gravado del año (de tus XML)')}${campo('retenido','ISR ya retenido')}${campo('chambitas','Chambitas cobradas')}${campo('gastos','Gastos facturados de la actividad (opción B)')}${campo('personales','Deducciones personales facturadas')}
    <label class="marca"><input type="checkbox" data-sat="conIva" ${satForm.conIva?'checked':''}> Lo que cobro ya incluye IVA 16%</label>
    <div class="tarjeta"><h2>A · RESICO</h2>${s.a?`ISR sueldo ${$$(s.a.isrSueldo)}<br>ISR chambitas ${$$(s.a.isrChambitas)}<br>${res(s.a.saldo)}<br><small>IVA aparte: ${$$(s.a.iva)}</small>`:'Rebasas el límite de RESICO.'}<br><small>Solo aplica si estás inscrito en RESICO en ese periodo.</small></div>
    <div class="tarjeta"><h2>B · Actividad empresarial y profesional</h2>Utilidad ${$$(s.b.utilidad)}<br>ISR total ${$$(s.b.isr)}<br>${res(s.b.saldo)}<br><small>IVA aparte: ${$$(s.b.iva)}</small></div>
    <details class="tarjeta"><summary>Editar tasas de ${esc(satForm.anio)}</summary><label>[límite inferior, cuota fija, %] y RESICO [hasta, %]<textarea id="tabla" rows="8">${esc(JSON.stringify(tabla))}</textarea></label><button data-accion="tabla">Guardar tasas</button></details>`;
  },
};

function comparar() {
  const caja = $('#cmp'); if (!caja) return;
  const monto = +$('#cmp-monto').value || 0, dias = +$('#cmp-dias').value || 0;
  caja.innerHTML = lista(datos.cuentas.filter(c => !L.esEfectivo(c)).map(c => [c.nombre, L.rendimiento(c, monto, dias)]).sort((a,b) => b[1]-a[1]), ([n,v]) => `<div class="fila"><span>${esc(n)}</span><b>${$$(v)}</b></div>`, 'Sin cuentas.');
}
function tengo() {
  if (!datos.cuentas.length) return '<div class="tarjeta">Empieza por decirle a DINOVA cuánto tienes hoy.<br><button class="principal" data-accion="cartera">💵 Poner mi cartera</button></div>';
  const suma = (lista, k) => lista.reduce((s,c) => s + (+c[k]||0), 0);
  const efectivo = datos.cuentas.filter(L.esEfectivo), bancos = datos.cuentas.filter(c => !L.esEfectivo(c));
  return `<div class="tarjeta"><small>Lo que puedo usar hoy</small><div class="fila"><span>💵 Cartera<br><b>${efectivo.length ? $$(suma(efectivo,'saldo')) : '—'}</b></span><span>💳 Cuentas<br><b>${$$(suma(bancos,'saldo'))}</b></span><span>🔒 Apartado<br><b>${$$(suma(datos.cuentas,'apartado'))}</b></span></div>${efectivo.length ? '' : '<button data-accion="cartera">💵 Agregar mi cartera</button>'}</div>`;
}
const miNombre = () => datos?.ajustes.find(x => x.id === 'perfil')?.nombre || nombre;
function consejo() {
  const correo = almacen.correo;
  const total = datos.retos.reduce((s, r) => s + juntado(r, miLado(r, correo)), 0) + datos.metas.reduce((s, m) => s + (m.aportes ?? []).reduce((t, x) => t + x.monto, 0), 0);
  if (total < 1000) return '';
  return `<div class="tarjeta">💡 Llevas <b>${$$(total)}</b> apartados. Tenlos en una cuenta que dé rendimiento (SOFIPO, banco o CETES) y revisa la tasa cada 3 meses. Si los vas a usar en uno o dos años, no los metas en acciones: pueden bajar justo cuando los necesites.</div>`;
}
const mesLargo = f => { const [a,m] = f.split('-'); return new Date(+a, m-1, 1).toLocaleDateString('es-MX', { month:'long', year:'numeric' }); };
const pagoFijo = d => datos.recurrentes.find(p => p.deudaId === d.id);
const proyectar = d => L.proyeccionDeuda(d, pagoFijo(d)?.monto);
const nombreCuenta = id => datos.cuentas.find(c => c.id === id)?.nombre;
function detalleDeuda(d) {
  const p = proyectar(d), debo = d.sentido === 'debo', abonos = [...(d.abonos ?? [])].sort((a,b) => a.fecha.localeCompare(b.fecha));
  const previo = Math.max(0, (+d.abonado||0) - abonos.reduce((s,x) => s + x.monto, 0));
  let resta = (+d.monto||0) - previo;
  const filas = abonos.map(x => { resta -= x.monto; const cuenta = nombreCuenta(x.cuenta);
    return `<div class="tarjeta fila"><div><b>${$$(x.monto)}</b> · ${esc(x.fecha)}<br><small>${cuenta?`${debo?'salió de':'llegó a'} ${esc(cuenta)} · `:''}quedaban ${$$(Math.max(0, resta))}</small></div><button class="mal" data-accion="quitar" data-col="deudas" data-id="${esc(d.id)}" data-abono="${d.abonos.indexOf(x)}">Quitar</button></div>`; });
  return `<button data-accion="volver">← Volver a deudas</button><h2>${esc(d.persona)}</h2>
    <div class="tarjeta"><small>${debo?'Le debo':'Me debe'} · ${esc(d.concepto)} · desde ${esc(d.fecha)}</small><div class="fila"><span>${debo?'He abonado':'Me ha abonado'}<br><b class="bien">${$$(d.abonado)}</b> de ${$$(d.monto)}</span><span>Falta<br><b class="${p.falta?'mal':'bien'}">${$$(p.falta)}</b></span></div><progress max="${+d.monto||1}" value="${+d.abonado||0}"></progress>
    <p>${!p.falta ? '🎉 Liquidada.' : p.fecha ? `A ${$$(p.ritmo)} al mes ${p.meses===1?'falta 1 pago':`faltan ${p.meses} pagos`}: terminas en <b>${mesLargo(p.fecha)}</b>.` : 'Toca Editar y pon cuánto se paga al mes para ver cuándo termina.'}</p>
    ${p.necesario ? `<p class="${p.ritmo && p.ritmo < p.necesario ? 'mal' : ''}">Para acabar en ${mesLargo(d.fechaLimite)} ${debo?'necesitas abonar':'te tiene que abonar'} ${$$(p.necesario)} al mes.</p>` : ''}
    <div>${p.falta?boton('abonar','deudas',d.id,'Abonar','principal'):''} ${boton('editar','deudas',d.id,'Editar')}</div></div>
    <h2>Historial de pagos</h2>${filas.reverse().join('') || '<p class="suave">Todavía no hay pagos con fecha.</p>'}
    ${previo ? `<p class="suave">Además ${$$(previo)} abonados antes, sin fecha.</p>` : ''}`;
}
// Cambia saldos; signo -1 deshace.
async function ajustar(cambios, signo = 1) {
  for (const [id, x] of Object.entries(cambios)) { const c = datos.cuentas.find(y => y.id === id); if (c) await almacen.guardar('cuentas', L.conCambio(c, x, signo)); }
}
const recordado = k => { try { return localStorage.getItem('dinova-' + k); } catch { return null; } };
const recordar = (k, v) => { try { localStorage.setItem('dinova-' + k, v); } catch {} };
function selector(name, titulo, opciones, elegido) {
  return `<label>${titulo}<select name="${name}" required>${elegido == null ? '<option value="" disabled selected>Elige…</option>' : ''}${opciones.map(([v,t]) => `<option value="${esc(v)}" ${v===elegido?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
}
// Ventana para confirmar con fecha, monto, cuenta y dónde quedó el dinero.
// cuenta: 'sale' | 'entra' (un pago o cobro). ahorro: apartar de una cuenta.
function preguntar(titulo, { monto, cuenta, ahorro, nota } = {}, hacer) {
  editando = { hacer };
  const cuentas = datos.cuentas.map(c => [c.id, `${c.nombre} (${$$(c.saldo)})`]);
  const opciones = [...cuentas, ['-', datos.cuentas.some(L.esEfectivo) ? 'No descontar' : 'Efectivo o no descontar']];
  const previa = k => { const v = recordado(k); return v && (v === 'misma' || v === '-' || cuentas.some(c => c[0] === v)) ? v : null; };
  $('#form').innerHTML = `<h2>${esc(titulo)}</h2>${nota ? `<p class="suave">${esc(nota)}</p>` : ''}
    ${monto === undefined ? '' : `<label>Monto<input name="monto" type="number" step="0.01" min="0.01" inputmode="decimal" required value="${esc(monto)}"></label>`}
    <label>Fecha<input name="fecha" type="date" required value="${L.hoy()}"></label>
    ${cuenta && cuentas.length ? selector('cuenta', cuenta === 'sale' ? '¿De qué cuenta salió?' : '¿A qué cuenta llegó?', opciones, previa(cuenta)) : ''}
    ${ahorro && cuentas.length ? selector('de', '¿De qué cuenta lo sacaste?', opciones, previa('de')) + selector('a', '¿Dónde quedó guardado?', [['misma','Apartado en esa misma cuenta'], ...datos.cuentas.map(c => [c.id, 'En ' + c.nombre]), ['-','En efectivo o en otro lado']], previa('a') ?? 'misma') : ''}
    ${ahorro ? `<label>Nombre del apartado (opcional)<input name="donde" maxlength="40" value="${esc(recordado('donde') ?? '')}" placeholder="Casita, boda"></label>` : ''}
    <div class="fila"><button value="cancelar" formnovalidate>Cancelar</button><button class="principal" value="ok">Confirmar</button></div>`;
  $('#dlg').showModal();
}
// Traduce lo elegido en la ventana a lo que se guarda junto al aporte.
function ahorroElegido(v) {
  for (const k of ['de','a']) if (v[k]) recordar(k, v[k]);
  const de = v.de && v.de !== '-' ? v.de : '', a = v.a === '-' ? '' : v.a === 'misma' ? de : v.a || '';
  const texto = v.donde?.trim() ?? ''; recordar('donde', texto);
  return { fecha: v.fecha, de, a, donde: texto || nombreCuenta(a) || 'Efectivo' };
}
const cuentaElegida = (v, tipo) => { if (v.cuenta) recordar(tipo, v.cuenta); return v.cuenta && v.cuenta !== '-' ? v.cuenta : ''; };
async function abonar(d, { fecha, monto, cuenta }, extra = {}) {
  const n = Math.min(monto, L.pendiente(d)); if (n <= 0) return;
  await almacen.guardar('deudas', { ...d, abonado: (+d.abonado||0) + n, abonos: [...(d.abonos ?? []), { fecha, monto: n, cuenta, ...extra }] });
}
const saldoCuenta = (id, n) => id ? ajustar({ [id]: { saldo: n, apartado: 0 } }) : null;
const sinDescontar = (r, lado) => (r[lado] ?? []).filter(n => r['f' + lado[1]]?.[n]?.de === undefined);
function actualizarCalculo() {
  const f = $('#nuevo-reto'); if (f) $('#calculo').textContent = calculo(+f.elements.paso.value, +f.elements.dias.value || 0, !!f.elements.pareja.value);
}
async function accionReto(b) {
  const { reto, id, lado, num } = b.dataset;
  if (reto === 'abrir') { retoAbierto = id; retoLado = null; scrollTo(0, 0); return render(); }
  if (reto === 'cerrar') { retoAbierto = null; return render(); }
  if (reto === 'lado') { retoLado = lado; return render(); }
  const r = datos.retos.find(x => x.id === retoAbierto);
  if (reto === 'marcar') {
    const mio = miLado(r, almacen.correo), n = +num;
    if (b.getAttribute('aria-pressed') === 'true') {
      const x = r['f' + mio[1]]?.[n];
      if (confirm(`¿Quitar los $${n}?${x?.de || x?.a ? ' Se regresan a tu cuenta.' : ''}`)) { await almacen.marcar(r.id, mio, n, false); if (x) await ajustar(L.apartar(x.de, x.a, n), -1); }
    }
    else preguntar(`¿Ya apartaste $${n}?`, { ahorro: true, nota: 'Haz la transferencia o guarda el efectivo y después confirma.' }, async v => { const x = ahorroElegido(v); await almacen.marcar(r.id, mio, n, true, x); await ajustar(L.apartar(x.de, x.a, n)); });
  }
  if (reto === 'descontar') {
    const mio = miLado(r, almacen.correo), faltan = sinDescontar(r, mio), suma = faltan.reduce((s,n) => s+n, 0);
    preguntar(`Descontar ${$$(suma)} que ya apartaste`, { ahorro: true, nota: 'Si ya habías bajado a mano el saldo de esa cuenta, cancela: se restaría dos veces.' }, async v => {
      const x = ahorroElegido(v);
      for (const n of faltan) { const previo = r['f' + mio[1]]?.[n]; await almacen.marcar(r.id, mio, n, true, { ...x, fecha: previo?.fecha ?? x.fecha }); }
      await ajustar(L.apartar(x.de, x.a, suma));
    });
  }
  if (reto === 'borrar' && confirm('¿Borrar el reto para los dos?')) { retoAbierto = null; await almacen.borrarReto(r.id); render(); }
}
document.addEventListener('submit', async e => {
  if (e.target.id !== 'nuevo-reto') return;
  e.preventDefault();
  const f = e.target.elements, pareja = f.pareja.value.trim().toLowerCase();
  await almacen.crearReto({ nombre: f.nombre.value.trim(), paso: +f.paso.value, dias: Math.min(400, Math.max(1, Math.round(+f.dias.value))), miembros: pareja && pareja !== almacen.correo ? [pareja] : [] });
});
function render() {
  if (!datos) return;
  $('#menu').innerHTML = Object.entries(VISTAS).map(([k,v]) => `<button data-vista="${k}" class="${k===vista?'activa':''}"><span>${v[0]}</span>${v[1]}</button>`).join('');
  $('#pantalla').innerHTML = (demo ? '<p class="suave">Modo demo: datos inventados.</p>' : '') + pintar[vista]();
  const r = vista === 'metas' && datos.retos.find(x => x.id === retoAbierto);
  if (r && datos.cuentas.length) {
    const suma = sinDescontar(r, miLado(r, almacen.correo)).reduce((s,n) => s+n, 0);
    if (suma) $('#pantalla .casillas').insertAdjacentHTML('beforebegin', `<div class="tarjeta">Tienes ${$$(suma)} tachados que no se han restado de ninguna cuenta.<br><button class="principal" data-reto="descontar">Descontarlos</button></div>`);
  }
  comparar(); actualizarCalculo();
  $('#pantalla').classList.toggle('quieto', !!retoAbierto);
}

// ---------- Formularios ----------
const CAMPOS = {
  movimientos: [['monto','Monto','number'],['tipo','Tipo',['gasto','ingreso','reembolso','traspaso']],['categoria','Categoría',L.CATEGORIAS],['cuenta','¿De dónde salió o a dónde entró?','cuenta'],['destino','Si es traspaso, ¿a dónde pasó?','cuenta'],['fecha','Fecha','date'],['origen','Si es ingreso, origen',['otro','chambita','nomina']],['nota','Nota','text']],
  cuentas: [['nombre','Nombre del banco o app','text'],['saldo','Saldo disponible (sin lo apartado)','number'],['apartado','Apartado (ahorro que no vas a gastar)','number'],['tasa','Tasa anual %','number'],['tope','Tope de esa tasa (vacío = sin tope)','number'],['tasaExcedente','Tasa arriba del tope %','number'],['finPromo','Fin de promoción','date'],['tasaDespues','Tasa al terminar la promo %','number'],['condiciones','Condiciones','text']],
  deudas: [['sentido','¿Quién debe?',['me_deben','debo']],['persona','Persona','text'],['concepto','Concepto','text'],['monto','Monto total','number'],['abonado','Ya abonado','number'],['fecha','Fecha','date'],['mensual','Pago al mes (opcional)','number'],['fechaLimite','Quiero que termine en (opcional)','month']],
  metas: [['nombre','Nombre','text'],['objetivo','Objetivo','number'],['ahorrado','Llevas (en el carro: lo ya pagado)','number'],['mensual','Aportas al mes','number'],['fechaLimite','Fecha deseada','month']],
  recurrentes: [['nombre','Nombre','text'],['clase','¿Es pago o cobro?',['pago','cobro']],['monto','Monto','number'],['categoria','Categoría',L.CATEGORIAS],['semana','Semana del mes (1 a 4)','number'],['deudaId','¿Es abono de una deuda?','deuda'],['metaId','¿Abona a una meta de ahorro?','meta']],
};
function control([k,t,tipo], v) {
  if (tipo === 'cuenta') tipo = [['','No mover ningún saldo'], ...datos.cuentas.map(c => [c.id, `${c.nombre} (${$$(c.saldo)})`])];
  if (tipo === 'deuda') tipo = [['','No'], ...datos.deudas.map(d => [d.id, `${d.sentido === 'debo' ? 'Debo a' : 'Me debe'} ${d.persona} · ${d.concepto}`])];
  if (tipo === 'meta') tipo = [['','Ninguna'], ...datos.metas.map(m => [m.id, m.nombre])];
  if (Array.isArray(tipo)) return `<label>${t}<select name="${k}">${tipo.map(o => { const [val,txt] = Array.isArray(o)?o:[o,o.replace('_',' ')]; return `<option value="${esc(val)}" ${val===v?'selected':''}>${esc(txt)}</option>`; }).join('')}</select></label>`;
  const extra = tipo === 'number' ? 'step="0.01" min="0" inputmode="decimal"' : '';
  const req = ['monto','nombre','persona','objetivo','fecha'].includes(k) ? 'required' : '';
  return `<label>${t}<input name="${k}" type="${tipo}" ${extra} ${req} value="${esc(v)}"></label>`;
}
let editando;
function campos(col, item) {
  if (col === 'cuentas' && L.esEfectivo(item)) return [['nombre','Nombre','text'],['saldo','¿Cuánto efectivo traes hoy?','number'],['apartado','Apartado (ahorro que no vas a gastar)','number']];
  return CAMPOS[col].filter(c => c[2] !== 'cuenta' || datos.cuentas.length);
}
function abrir(col, item = {}, aviso = '') {
  const def = col === 'movimientos' ? { tipo:'gasto', categoria:'Comida', fecha:L.hoy() } : col === 'deudas' ? { fecha:L.hoy(), sentido:'me_deben' } : col === 'recurrentes' ? { semana:1 } : {};
  if (col === 'movimientos' && !item.id && !item.cuenta) {
    const ultima = recordado('sale');
    def.cuenta = (datos.cuentas.find(c => c.id === ultima) ?? datos.cuentas.find(L.esEfectivo))?.id ?? '';
  }
  editando = { col, item: { ...def, ...item } };
  $('#form').innerHTML = `${aviso?`<p class="mal">${esc(aviso)}</p>`:''}
    ${col==='movimientos'&&!item.id?'<label>Foto de ticket, PDF o XML<input type="file" id="archivo" accept="image/*,.pdf,.xml"></label><small id="estado"></small>':''}
    ${col==='movimientos'&&item.id&&item.cuenta===undefined&&datos.cuentas.length?'<p class="suave">Este registro es anterior: déjalo sin mover saldo, tu saldo actual ya lo toma en cuenta.</p>':''}
    ${campos(col, editando.item).map(c => control(c, editando.item[c[0]] ?? '')).join('')}
    <div class="fila"><button value="cancelar" formnovalidate>Cancelar</button>${item.id?'<button type="button" data-accion="borrar" class="mal">Borrar</button>':''}<button class="principal" value="ok">Guardar</button></div>`;
  if (!$('#dlg').open) $('#dlg').showModal();
}

$('#form').addEventListener('submit', async e => {
  if (e.submitter?.value !== 'ok') return;
  if (editando.hacer) return editando.hacer(Object.fromEntries(new FormData($('#form'))));
  const { col, item } = editando;
  const nuevo = { ...item };
  for (const [k,,tipo] of campos(col, item)) { const v = $('#form').elements[k].value; nuevo[k] = tipo === 'number' ? (v === '' ? '' : Number(v)) : v.trim(); }
  if (nuevo.uuid && datos.movimientos.some(m => m.uuid === nuevo.uuid && m.id !== nuevo.id)) { e.preventDefault(); alert('Ese CFDI ya está registrado.'); return; }
  if (col === 'movimientos') satForm = null;
  const cambios = col === 'movimientos' ? L.efectoMov(nuevo, item.id ? item : null) : null;
  if (nuevo.cuenta) recordar('sale', nuevo.cuenta);
  await almacen.guardar(col, nuevo);
  if (cambios) await ajustar(cambios);
});

document.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) { const t = e.target.closest('[data-ver]'); if (t) { deudaAbierta = t.dataset.ver; scrollTo(0, 0); render(); } return; }
  const { accion, col, id, vista: v } = b.dataset;
  if (b.dataset.reto) return accionReto(b);
  if (v) { deudaAbierta = null; retoAbierto = null; if (v !== vista) satForm = null; vista = v; return render(); }
  if (b.id === 'mas') return abrir('movimientos');
  const item = col && datos[col].find(x => x.id === id);
  if (accion === 'nuevo') abrir(col);
  if (accion === 'editar') abrir(col, item);
  if (accion === 'borrar' && confirm('¿Borrar este registro?')) {
    const { col: c, item: x } = editando;
    const cambios = c === 'movimientos' ? L.efectoMov(null, x) : null;
    await almacen.borrar(c, x.id); if (cambios) await ajustar(cambios); $('#dlg').close();
  }
  if (accion === 'cartera') abrir('cuentas', { nombre: 'Cartera', efectivo: true });
  if (accion === 'ver') { deudaAbierta = id; scrollTo(0, 0); render(); }
  if (accion === 'volver') { deudaAbierta = null; render(); }
  if (accion === 'abonar') { const debo = item.sentido === 'debo', tipo = debo ? 'sale' : 'entra';
    preguntar(debo ? `Pago a ${item.persona}` : `${item.persona} te pagó`, { monto: L.pendiente(item), cuenta: tipo }, async v => {
      const n = Math.min(+v.monto, L.pendiente(item)), cuenta = cuentaElegida(v, tipo);
      await abonar(item, { fecha: v.fecha, monto: n, cuenta });
      await saldoCuenta(cuenta, debo ? -n : n);
    });
  }
  if (accion === 'quitar') {
    const i = +b.dataset.abono, x = item.abonos[i];
    if (confirm(`¿Quitar el pago de ${$$(x.monto)} del ${x.fecha}?${x.cuenta ? ' También se corrige el saldo.' : ''}`)) {
      await almacen.guardar('deudas', { ...item, abonado: Math.max(0, (+item.abonado||0) - x.monto), abonos: item.abonos.filter((_, k) => k !== i) });
      if (!x.mov || datos.movimientos.some(m => m.id === x.mov)) await saldoCuenta(x.cuenta, item.sentido === 'debo' ? x.monto : -x.monto);
      if (x.mov) await almacen.borrar('movimientos', x.mov);
      const fijo = datos.recurrentes.find(p => p.id === x.fijo);
      if (fijo?.pagadoFecha === x.fecha) await almacen.guardar('recurrentes', { ...fijo, pagadoMes: '', pagadoFecha: '' });
    }
  }
  if (accion === 'aportar') preguntar(`Aportar a ${item.nombre}`, { monto: item.mensual || '', ahorro: true }, async v => {
    const x = ahorroElegido(v), n = +v.monto;
    await almacen.guardar('metas', { ...item, ahorrado: (+item.ahorrado||0) + n, aportes: [...(item.aportes ?? []), { ...x, monto: n }] });
    await ajustar(L.apartar(x.de, x.a, n));
  });
  if (accion === 'descontar') {
    const faltan = item.aportes.filter(x => x.de === undefined), suma = faltan.reduce((s,x) => s + x.monto, 0);
    preguntar(`Descontar ${$$(suma)} de ${item.nombre}`, { ahorro: true, nota: 'Si ya habías bajado a mano el saldo de esa cuenta, cancela: se restaría dos veces.' }, async v => {
      const x = ahorroElegido(v);
      await almacen.guardar('metas', { ...item, aportes: item.aportes.map(y => y.de === undefined ? { ...y, de: x.de, a: x.a } : y) });
      await ajustar(L.apartar(x.de, x.a, suma));
    });
  }
  if (accion === 'pagar') {
    const cobro = item.clase === 'cobro', tipo = cobro ? 'entra' : 'sale';
    const deuda = datos.deudas.find(d => d.id === item.deudaId);
    preguntar(cobro ? `¿Recibiste ${item.nombre}?` : `¿Pagaste ${item.nombre}?`, { monto: item.monto, cuenta: tipo, nota: (cobro ? 'Se registra como ingreso. Si también subes el XML de tu nómina, borra uno para no duplicar.' : 'Se registra como gasto.') + (deuda ? ` Se abona a la deuda con ${deuda.persona}.` : '') }, async v => {
      satForm = null;
      const cuenta = cuentaElegida(v, tipo), mov = nuevoId();
      await almacen.guardar('recurrentes', { ...item, pagadoMes: v.fecha.slice(0,7), pagadoFecha: v.fecha });
      await almacen.guardar('movimientos', { id: mov, fecha: v.fecha, monto: +v.monto, tipo: cobro ? 'ingreso' : 'gasto', categoria: item.categoria, nota: item.nombre, cuenta });
      await saldoCuenta(cuenta, cobro ? +v.monto : -v.monto);
      if (deuda) await abonar(deuda, { fecha: v.fecha, monto: +v.monto, cuenta }, { mov, fijo: item.id });
      const meta = !cobro && datos.metas.find(m => m.id === item.metaId);
      if (meta) await almacen.guardar('metas', { ...meta, ahorrado: (+meta.ahorrado||0) + +v.monto });
    });
  }
  if (accion === 'clave') { await sesion.fb.recuperar(sesion.u.email); alert('Te enviamos un correo para cambiar tu contraseña. Revisa también spam.'); }
  if (accion === 'salir') await sesion.fb.salir();
  if (accion === 'exportar') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 1)], { type:'application/json' })); a.download = `dinova-${L.hoy()}.json`; a.click(); URL.revokeObjectURL(a.href); }
  if (accion === 'tabla') try { const t = JSON.parse($('#tabla').value); if (!t.anual?.length || !t.resico?.length) throw 0; await almacen.guardar('ajustes', { id:'sat-'+satForm.anio, json: JSON.stringify(t) }); } catch { alert('Formato inválido.'); }
});

document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'mi-nombre') await almacen.guardar('ajustes', { id: 'perfil', nombre: t.value.trim() });
  if (t.id === 'mes' && t.value) { mes = t.value; render(); }
  if (t.dataset.sat) { const k = t.dataset.sat; satForm[k] = t.type === 'checkbox' ? t.checked : +t.value; if (k === 'anio') satForm = { anio: t.value }; render(); }
  if (t.id === 'archivo' && t.files[0]) {
    const estado = $('#estado'); estado.textContent = 'Leyendo…';
    try {
      const d = await leerArchivo(t.files[0], m => estado.textContent = m);
      if (!d.fecha) d.fecha = L.hoy();
      abrir('movimientos', d, d.dudoso ? 'No encontré el total con claridad. Revisa el monto.' : 'Revisa los datos antes de guardar.');
    } catch (err) { estado.textContent = 'No pude leerlo: ' + err.message; }
  }
  if (t.id === 'importar' && t.files[0]) try {
    const r = JSON.parse(await t.files[0].text());
    if (!confirm('Se agregarán o reemplazarán los registros del respaldo. ¿Seguir?')) return;
    for (const c of COLECCIONES) for (const x of r[c] ?? []) await almacen.guardar(c, x);
  } catch { alert('Respaldo inválido.'); }
});
document.addEventListener('input', e => { if (e.target.id?.startsWith('cmp-')) comparar(); if (e.target.form?.id === 'nuevo-reto') actualizarCalculo(); });

// ---------- Arranque ----------
const alCambiar = d => { datos = d; $('#menu').hidden = $('#mas').hidden = false; if (!$('#dlg').open) render(); };
$('#dlg').addEventListener('close', render);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

async function arrancar() {
  if (demo) { almacen = await almacenDemo(alCambiar); $('#perfil').hidden = false; return; }
  const fb = await iniciarFirebase();
  if (!fb) { $('#pantalla').innerHTML = '<p>Firebase aún no está configurado. <a href="?demo">Probar con datos inventados</a></p>'; return; }
  fb.observar(u => {
    almacen?.cerrar(); datos = null;
    $('#perfil').hidden = !u?.emailVerified; sesion = u ? { u, fb } : null; $('#menu').hidden = $('#mas').hidden = true;
    nombre = u?.displayName?.split(' ')[0] ?? ''; satForm = null; vista = 'inicio';
    if (!u) return pantallaAcceso(fb);
    if (!u.emailVerified) return pantallaVerificar(fb, u);
    retoAbierto = null;
    almacen = fb.almacen(u, alCambiar, err => {
      if (err.code !== 'permission-denied') return alert(err.message);
      datos = null; $('#menu').hidden = $('#mas').hidden = true;
      $('#pantalla').innerHTML = '<div class="tarjeta">No pudimos abrir tus datos. Toca Salir y vuelve a entrar. Si sigue, avisa a Luis.</div>';
    });
  });
}
arrancar().catch(e => $('#pantalla').textContent = 'Error al iniciar: ' + e.message);
