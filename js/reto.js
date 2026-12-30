// Reto de ahorro: cada día se tacha un número. Compartido entre dos correos.
export const numeros = r => Array.from({ length: r.dias }, (_, i) => (i + 1) * r.paso);
export const totalLado = r => r.paso * r.dias * (r.dias + 1) / 2;
export const juntado = (r, lado) => (r[lado] ?? []).reduce((s, n) => s + n, 0);
export const miLado = (r, correo) => r.miembros[0] === correo ? 'm0' : 'm1';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const $$ = n => n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
const lados = r => r.miembros.length > 1 ? ['m0', 'm1'] : ['m0'];
const etiqueta = (r, lado, correo) => lado === miLado(r, correo) ? 'Mi lado' : 'Su lado';

function barra(r, lado, correo) {
  const j = juntado(r, lado), t = totalLado(r);
  return `<div class="${lado}"><div class="fila"><span>${etiqueta(r, lado, correo)}</span><b>${$$(j)} de ${$$(t)}</b></div><progress max="${t}" value="${j}"></progress></div>`;
}
const resumen = (r, correo) => lados(r).map(l => barra(r, l, correo)).join('') +
  (r.miembros.length > 1 ? `<div class="fila"><span>Juntos</span><b>${$$(juntado(r, 'm0') + juntado(r, 'm1'))} de ${$$(totalLado(r) * 2)}</b></div>` : '');

export function vistaRetos(retos, correo, abierto, lado) {
  const r = retos.find(x => x.id === abierto);
  if (r) {
    const ver = lado ?? miLado(r, correo), mio = ver === miLado(r, correo), hechos = new Set(r[ver] ?? []);
    return `<button data-reto="cerrar">← Volver a metas</button><h2>${esc(r.nombre)}</h2><div class="tarjeta">${resumen(r, correo)}</div>
    ${r.miembros.length > 1 ? `<div class="fila">${lados(r).map(l => `<button data-reto="lado" data-lado="${l}" class="${l === ver ? 'principal' : ''}">${etiqueta(r, l, correo)}</button>`).join('')}</div>` : ''}
    <p class="suave">${mio ? 'Toca el número que juntaste hoy. Tócalo otra vez para quitarlo.' : 'Solo puedes ver su lado.'} Llevas ${hechos.size} de ${r.dias} días.</p>
    <div class="casillas ${ver}">${numeros(r).map(n => `<button data-reto="marcar" data-num="${n}" aria-pressed="${hechos.has(n)}" ${mio ? '' : 'disabled'}>${n}</button>`).join('')}</div>
    ${Object.entries(r['f' + ver[1]] ?? {}).sort((a, b) => b[1].fecha.localeCompare(a[1].fecha)).slice(0, 5).map(([n, x]) => `<div class="tarjeta fila"><span>✅ $${esc(n)}</span><small>${esc(x.fecha)} · ${esc(x.donde)}</small></div>`).join('')}
    ${r.miembros[0] === correo ? '<button data-reto="borrar" class="mal">Borrar reto</button>' : ''}`;
  }
  return `<h2>Retos de ahorro</h2>${retos.map(x => `<div class="tarjeta"><div class="fila"><b>${esc(x.nombre)}</b><button class="principal" data-reto="abrir" data-id="${esc(x.id)}">Abrir</button></div>${resumen(x, correo)}</div>`).join('')}
  <details class="tarjeta"><summary>Nuevo reto de ahorro</summary><form id="nuevo-reto">
    <label>Nombre<input name="nombre" maxlength="60" value="Nuestra casita" required></label>
    <label>Cómo sube<select name="paso"><option value="1">De $1 en $1</option><option value="2">De $2 en $2</option></select></label>
    <label>Días<input name="dias" type="number" min="1" max="400" value="367" required></label>
    <label>Correo de tu pareja (opcional)<input name="pareja" type="email"></label>
    <p class="suave" id="calculo"></p><button class="principal">Crear reto</button></form></details>`;
}
export function calculo(paso, dias, dos) {
  const t = totalLado({ paso, dias });
  return `Cada persona juntaría ${$$(t)}, unos ${$$(t / dias * 30)} al mes en promedio.${dos ? ` Entre los dos: ${$$(t * 2)}.` : ''}`;
}
