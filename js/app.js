// Pantalla: pinta el estado y manda los cambios al almacén.
import * as L from './logica.js';
import { TABLAS, simular } from './sat.js';
import { vistaRetos, calculo, miLado, juntado } from './reto.js';
import { leerArchivo } from './lectores.js';
import { pantallaAcceso, pantallaVerificar } from './acceso.js';
import { COLECCIONES, almacenDemo, iniciarFirebase } from './datos.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const $$ = n => (Number(n)||0).toLocaleString('es-MX', { style:'currency', currency:'MXN' });
const demo = new URLSearchParams(location.search).has('demo');
let datos, almacen, vista = 'inicio', mes = L.hoy().slice(0,7), satForm = null;
const VISTAS = { inicio:['🏠','Inicio'], movimientos:['🧾','Gastos'], cuentas:['💳','Cuentas'], deudas:['🤝','Deudas'], metas:['🎯','Metas'], sat:['📊','SAT'] };
const COLORES = ['#7fd0ff','#4d6bff','#b18cff','#6ee7b7','#ffd166','#ff8d8d','#f78fd0','#5eead4','#c7d2e0','#ff9f5a'];
let nombre = '', retoAbierto = null, retoLado = null, sesion = null;

const boton = (accion, col, id, texto, clase='') => `<button class="${clase}" data-accion="${accion}" data-col="${col}" data-id="${esc(id)}">${texto}</button>`;
const lista = (items, fn, vacio) => items.length ? items.map(fn).join('') : `<p class="suave">${vacio}</p>`;

const pintar = {
  inicio() {
    const r = L.resumenMes(datos.movimientos, mes), t = L.totalesDeudas(datos.deudas);
    const cats = Object.entries(r.categorias).sort((a,b)=>b[1]-a[1]);
    let acum = 0;
    const tramos = cats.map(([,v],i) => { const a = acum; acum += v / r.gastado * 100; return `${COLORES[i%10]} ${a}% ${acum}%`; });
    return `<p>¡Hola${miNombre() ? ', ' + esc(miNombre()) : ''}! 👋</p><label>Mes<input type="month" id="mes" value="${mes}"></label>
    <div class="saldo"><small>Me queda este mes</small><strong>${$$(r.disponible)}</strong><div class="fila"><div><small>⬆ Recibido</small><b>${$$(r.recibido)}</b></div><div><small>⬇ Gastado</small><b>${$$(r.gastado)}</b></div></div></div>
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
    return `<label>Mes<input type="month" id="mes" value="${mes}"></label>` + lista(ms, m => `<div class="tarjeta fila"><div><b class="${m.tipo==='ingreso'?'bien':m.tipo==='gasto'?'mal':''}">${$$(m.monto)}</b> ${esc(m.categoria)}<br><small>${esc(m.fecha)} · ${esc(m.tipo)} · ${esc(m.nota)}</small></div>${boton('editar','movimientos',m.id,'Editar')}</div>`, 'Nada registrado este mes.');
  },
  cuentas() {
    return lista(datos.cuentas, c => `<div class="tarjeta"><div class="fila"><b>${esc(c.nombre)}</b>${boton('editar','cuentas',c.id,'Editar')}</div>${$$(c.saldo)} al ${esc(c.tasa)}% ${c.tope?'hasta '+$$(c.tope):''}<br><small>Estimado 30 días: ${$$(L.rendimiento(c, +c.saldo||0, 30))} antes de impuestos${c.finPromo?` · promo hasta ${esc(c.finPromo)}${c.finPromo<L.hoy()?' (VENCIDA)':''}`:''}<br>${esc(c.condiciones)}</small></div>`, 'Agrega tus cuentas.') +
    boton('nuevo','cuentas','','Agregar cuenta','principal') +
    `<h2>¿Dónde me conviene?</h2><div class="tarjeta"><label>Monto<input id="cmp-monto" type="number" value="10000"></label><label>Días<input id="cmp-dias" type="number" value="90"></label><div id="cmp"></div></div>`;
  },
  deudas() {
    const g = s => datos.deudas.filter(d => d.sentido === s).sort((a,b) => L.pendiente(b) - L.pendiente(a));
    const card = d => `<div class="tarjeta"><div class="fila"><b>${esc(d.persona)}</b><b>${L.pendiente(d)?$$(L.pendiente(d)):'Liquidada'}</b></div><small>${esc(d.fecha)} · ${esc(d.concepto)} · abonado ${$$(d.abonado)} de ${$$(d.monto)}</small><div>${L.pendiente(d)?boton('abonar','deudas',d.id,'Abonar','principal'):''} ${boton('editar','deudas',d.id,'Editar')}</div></div>`;
    return `<h2>Me deben</h2>${lista(g('me_deben'),card,'Nadie te debe.')}<h2>Debo</h2>${lista(g('debo'),card,'No debes nada.')}${boton('nuevo','deudas','','Agregar deuda o préstamo','principal')}<p class="suave">Las compras que haces para otros van aquí, no en tus gastos.</p>`;
  },
  metas() {
    const retos = vistaRetos(datos.retos, almacen?.correo ?? 'yo@demo.mx', retoAbierto, retoLado);
    if (datos.retos.some(r => r.id === retoAbierto)) return retos;
    return consejo() + lista(datos.metas, m => { const p = L.proyeccionMeta(m); return `<div class="tarjeta"><div class="fila"><b>${esc(m.nombre)}</b>${boton('editar','metas',m.id,'Editar')}</div><progress max="100" value="${p.avance}"></progress><small>${$$(m.ahorrado)} de ${$$(m.objetivo)} · ${p.falta===0?'¡Lograda!':p.fecha?`llegas hacia ${p.fecha}`:'pon un ahorro mensual'}${p.necesario?` · para ${esc(m.fechaLimite)} necesitas ${$$(p.necesario)}/mes`:''}</small>${(m.aportes??[]).slice(-3).reverse().map(x => `<br><small>✅ ${esc(x.fecha)} · ${$$(x.monto)} · ${esc(x.donde)}</small>`).join('')}<div>${boton('aportar','metas',m.id,'Aportar','principal')}</div></div>`; }, 'Crea tus metas: carro, boda, casa.') + boton('nuevo','metas','','Agregar meta','principal') + retos;
  },
  perfil() {
    return `<h2>Mi perfil</h2><div class="tarjeta"><label>Mi nombre<input id="mi-nombre" maxlength="40" value="${esc(miNombre())}"></label><small>${esc(sesion?.u.email ?? 'Modo demo')}</small></div>
    <div class="tarjeta"><p>${datos.movimientos.length} movimientos · ${datos.metas.length} metas · ${datos.retos.length} retos</p><button data-accion="exportar">Exportar respaldo</button> ${sesion ? '<button data-accion="clave">Cambiar contraseña</button> <button data-accion="salir" class="mal">Cerrar sesión</button>' : ''}</div>
    <p class="suave">DINOVA versión 1.0</p>`;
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
  caja.innerHTML = lista(datos.cuentas.map(c => [c.nombre, L.rendimiento(c, monto, dias)]).sort((a,b) => b[1]-a[1]), ([n,v]) => `<div class="fila"><span>${esc(n)}</span><b>${$$(v)}</b></div>`, 'Sin cuentas.');
}
const miNombre = () => datos?.ajustes.find(x => x.id === 'perfil')?.nombre || nombre;
function consejo() {
  const correo = almacen.correo;
  const total = datos.retos.reduce((s, r) => s + juntado(r, miLado(r, correo)), 0) + datos.metas.reduce((s, m) => s + (m.aportes ?? []).reduce((t, x) => t + x.monto, 0), 0);
  if (total < 1000) return '';
  return `<div class="tarjeta">💡 Llevas <b>${$$(total)}</b> apartados. Tenlos en una cuenta que dé rendimiento (SOFIPO, banco o CETES) y revisa la tasa cada 3 meses. Si los vas a usar en uno o dos años, no los metas en acciones: pueden bajar justo cuando los necesites.</div>`;
}
// Ventana para confirmar con fecha, monto y dónde quedó el dinero.
function preguntar(titulo, { monto, donde, nota } = {}, hacer) {
  editando = { hacer };
  $('#form').innerHTML = `<h2>${esc(titulo)}</h2>${nota ? `<p class="suave">${esc(nota)}</p>` : ''}
    ${monto === undefined ? '' : `<label>Monto<input name="monto" type="number" step="0.01" min="0.01" inputmode="decimal" required value="${esc(monto)}"></label>`}
    <label>Fecha<input name="fecha" type="date" required value="${L.hoy()}"></label>
    ${donde ? `<label>¿Dónde lo dejaste?<input name="donde" list="lugares" maxlength="40" required placeholder="SOFIPO, tarjeta, efectivo"></label><datalist id="lugares">${[...datos.cuentas.map(c => c.nombre), 'Efectivo'].map(n => `<option value="${esc(n)}">`).join('')}</datalist>` : ''}
    <div class="fila"><button value="cancelar" formnovalidate>Cancelar</button><button class="principal" value="ok">Confirmar</button></div>`;
  $('#dlg').showModal();
}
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
    if (b.getAttribute('aria-pressed') === 'true') { if (confirm(`¿Quitar los $${n}?`)) await almacen.marcar(r.id, mio, n, false); }
    else preguntar(`¿Ya apartaste $${n}?`, { donde: true, nota: 'Haz la transferencia o guarda el efectivo y después confirma.' }, v => almacen.marcar(r.id, mio, n, true, v));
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
  comparar(); actualizarCalculo();
  $('#pantalla').classList.toggle('quieto', !!retoAbierto);
}

// ---------- Formularios ----------
const CAMPOS = {
  movimientos: [['monto','Monto','number'],['tipo','Tipo',['gasto','ingreso','reembolso','traspaso']],['categoria','Categoría',L.CATEGORIAS],['fecha','Fecha','date'],['origen','Si es ingreso, origen',['otro','chambita','nomina']],['nota','Nota','text']],
  cuentas: [['nombre','Nombre del banco o app','text'],['saldo','Saldo','number'],['tasa','Tasa anual %','number'],['tope','Tope de esa tasa (vacío = sin tope)','number'],['tasaExcedente','Tasa arriba del tope %','number'],['finPromo','Fin de promoción','date'],['tasaDespues','Tasa al terminar la promo %','number'],['condiciones','Condiciones','text']],
  deudas: [['sentido','¿Quién debe?',['me_deben','debo']],['persona','Persona','text'],['concepto','Concepto','text'],['monto','Monto total','number'],['abonado','Ya abonado','number'],['fecha','Fecha','date']],
  metas: [['nombre','Nombre','text'],['objetivo','Objetivo','number'],['ahorrado','Llevas (en el carro: lo ya pagado)','number'],['mensual','Aportas al mes','number'],['fechaLimite','Fecha deseada','month']],
  recurrentes: [['nombre','Nombre','text'],['clase','¿Es pago o cobro?',['pago','cobro']],['monto','Monto','number'],['categoria','Categoría',L.CATEGORIAS],['semana','Semana del mes (1 a 4)','number'],['metaId','Abona a la meta','meta']],
};
function control([k,t,tipo], v) {
  if (tipo === 'meta') tipo = [['','Ninguna'], ...datos.metas.map(m => [m.id, m.nombre])];
  if (Array.isArray(tipo)) return `<label>${t}<select name="${k}">${tipo.map(o => { const [val,txt] = Array.isArray(o)?o:[o,o.replace('_',' ')]; return `<option value="${esc(val)}" ${val===v?'selected':''}>${esc(txt)}</option>`; }).join('')}</select></label>`;
  const extra = tipo === 'number' ? 'step="0.01" min="0" inputmode="decimal"' : '';
  const req = ['monto','nombre','persona','objetivo','fecha'].includes(k) ? 'required' : '';
  return `<label>${t}<input name="${k}" type="${tipo}" ${extra} ${req} value="${esc(v)}"></label>`;
}
let editando;
function abrir(col, item = {}, aviso = '') {
  const def = col === 'movimientos' ? { tipo:'gasto', categoria:'Comida', fecha:L.hoy() } : col === 'deudas' ? { fecha:L.hoy(), sentido:'me_deben' } : col === 'recurrentes' ? { semana:1 } : {};
  editando = { col, item: { ...def, ...item } };
  $('#form').innerHTML = `${aviso?`<p class="mal">${esc(aviso)}</p>`:''}
    ${col==='movimientos'&&!item.id?'<label>Foto de ticket, PDF o XML<input type="file" id="archivo" accept="image/*,.pdf,.xml"></label><small id="estado"></small>':''}
    ${CAMPOS[col].map(c => control(c, editando.item[c[0]] ?? '')).join('')}
    <div class="fila"><button value="cancelar" formnovalidate>Cancelar</button>${item.id?'<button type="button" data-accion="borrar" class="mal">Borrar</button>':''}<button class="principal" value="ok">Guardar</button></div>`;
  if (!$('#dlg').open) $('#dlg').showModal();
}

$('#form').addEventListener('submit', async e => {
  if (e.submitter?.value !== 'ok') return;
  if (editando.hacer) return editando.hacer(Object.fromEntries(new FormData($('#form'))));
  const { col, item } = editando;
  const nuevo = { ...item };
  for (const [k,,tipo] of CAMPOS[col]) { const v = $('#form').elements[k].value; nuevo[k] = tipo === 'number' ? (v === '' ? '' : Number(v)) : v.trim(); }
  if (nuevo.uuid && datos.movimientos.some(m => m.uuid === nuevo.uuid && m.id !== nuevo.id)) { e.preventDefault(); alert('Ese CFDI ya está registrado.'); return; }
  if (col === 'movimientos') satForm = null;
  await almacen.guardar(col, nuevo);
});

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const { accion, col, id, vista: v } = b.dataset;
  if (b.dataset.reto) return accionReto(b);
  if (v) { retoAbierto = null; if (v !== vista) satForm = null; vista = v; return render(); }
  if (b.id === 'mas') return abrir('movimientos');
  const item = col && datos[col].find(x => x.id === id);
  if (accion === 'nuevo') abrir(col);
  if (accion === 'editar') abrir(col, item);
  if (accion === 'borrar' && confirm('¿Borrar este registro?')) { await almacen.borrar(editando.col, editando.item.id); $('#dlg').close(); }
  if (accion === 'abonar') preguntar(item.sentido === 'debo' ? `Pago a ${item.persona}` : `${item.persona} te pagó`, { monto: L.pendiente(item) }, v => {
    const n = Math.min(+v.monto, L.pendiente(item));
    return almacen.guardar('deudas', { ...item, abonado: (+item.abonado||0) + n, abonos: [...(item.abonos ?? []), { fecha: v.fecha, monto: n }] });
  });
  if (accion === 'aportar') preguntar(`Aportar a ${item.nombre}`, { monto: item.mensual || '', donde: true }, v =>
    almacen.guardar('metas', { ...item, ahorrado: (+item.ahorrado||0) + +v.monto, aportes: [...(item.aportes ?? []), { fecha: v.fecha, monto: +v.monto, donde: v.donde.trim() }] }));
  if (accion === 'pagar') {
    const cobro = item.clase === 'cobro';
    preguntar(cobro ? `¿Recibiste ${item.nombre}?` : `¿Pagaste ${item.nombre}?`, { monto: item.monto, nota: cobro ? 'Se registra como ingreso. Si también subes el XML de tu nómina, borra uno para no duplicar.' : 'Se registra como gasto.' }, async v => {
      satForm = null;
      await almacen.guardar('recurrentes', { ...item, pagadoMes: v.fecha.slice(0,7), pagadoFecha: v.fecha });
      await almacen.guardar('movimientos', { fecha: v.fecha, monto: +v.monto, tipo: cobro ? 'ingreso' : 'gasto', categoria: item.categoria, nota: item.nombre });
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
