// Pantallas de entrada: Google, correo y contraseña, recuperación y verificación.
const ERRORES = {
  'auth/invalid-credential': 'Correo o contraseña incorrectos.',
  'auth/wrong-password': 'Correo o contraseña incorrectos.',
  'auth/user-not-found': 'Correo o contraseña incorrectos.',
  'auth/invalid-email': 'Escribe un correo válido.',
  'auth/missing-password': 'Escribe tu contraseña.',
  'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
  'auth/email-already-in-use': 'Ese correo ya tiene cuenta. Entra o recupera la contraseña.',
  'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos.',
  'auth/network-request-failed': 'No hay conexión a internet.',
  'auth/popup-blocked': 'El navegador bloqueó la ventana. Permite ventanas emergentes.',
  'auth/popup-closed-by-user': 'Se cerró la ventana de Google antes de terminar.',
  'auth/operation-not-allowed': 'Ese método de acceso no está habilitado en Firebase.',
  'auth/unauthorized-domain': 'Esta dirección no está en los dominios autorizados de Firebase.',
};
export const mensajeError = e => ERRORES[e.code] ?? `No se pudo completar (${e.code ?? e.message}).`;

const $ = s => document.querySelector(s);
const avisar = (texto, ok) => { const a = $('#aviso'); a.textContent = texto; a.className = ok ? 'bien' : 'mal'; };
const intentar = async fn => { avisar('Un momento…', true); try { await fn(); } catch (e) { avisar(mensajeError(e)); } };

export function pantallaAcceso(fb) {
  $('#pantalla').innerHTML = `<div class="portada"><img src="iconos/logo.jpg" alt="DINOVA, tu dinero controlado">
    <button id="google" class="principal">Entrar con Google</button>
    <p class="suave">o con tu correo</p>
    <form id="acceso">
      <label>Correo<input name="correo" type="email" autocomplete="email" required></label>
      <label>Contraseña<input name="clave" type="password" autocomplete="current-password" minlength="6"></label>
      <button class="principal" value="entrar">Entrar</button>
      <button value="crear">Crear cuenta</button>
      <button type="button" id="olvide" class="enlace">¿Olvidaste tu contraseña?</button>
    </form><p id="aviso" role="status"></p><p><small>Tus datos se guardan en Firebase (Google). El administrador de la app tiene acceso técnico a ellos.</small></p></div>`;
  const form = $('#acceso');
  const datos = () => [form.elements.correo.value.trim().toLowerCase(), form.elements.clave.value];
  $('#google').onclick = () => intentar(() => fb.entrar());
  form.onsubmit = e => {
    e.preventDefault();
    const crear = e.submitter?.value === 'crear';
    intentar(() => crear ? fb.crear(...datos()) : fb.entrarCorreo(...datos()));
  };
  $('#olvide').onclick = () => {
    const [correo] = datos();
    if (!correo) return avisar('Escribe tu correo arriba y vuelve a tocar.');
    intentar(async () => { await fb.recuperar(correo); avisar('Si ese correo tiene cuenta, te llegará un enlace. Revisa también spam.', true); });
  };
}

export function pantallaVerificar(fb, u) {
  $('#pantalla').innerHTML = `<div class="portada tarjeta"><h2>Confirma tu correo</h2>
    <p>Enviamos un enlace a <b id="quien"></b>. Ábrelo y regresa (revisa spam).</p>
    <button id="ya" class="principal">Ya lo confirmé</button><button id="reenviar">Reenviar correo</button><p id="aviso" role="status"></p></div>`;
  $('#quien').textContent = u.email;
  $('#ya').onclick = () => intentar(async () => { await u.reload(); if (!u.emailVerified) return avisar('Todavía no aparece confirmado.'); await u.getIdToken(true); location.reload(); });
  $('#reenviar').onclick = () => intentar(async () => { await fb.verificar(u); avisar('Correo reenviado.', true); });
}
