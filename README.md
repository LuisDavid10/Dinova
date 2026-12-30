# DINOVA
Tu dinero, controlado. Creado por el Ing. Luis Hinojosa.

PWA de finanzas personales. Plan Spark de Firebase, sin Storage ni Functions.

## Instalar (una sola vez)
1. Instala Node 22 o más nuevo (nodejs.org).
2. En console.firebase.google.com crea un proyecto.
3. Authentication > Método de acceso: habilita **Google** y **Correo electrónico/contraseña**.
4. Firestore Database > Crear base de datos (modo producción, región de México o EE. UU.).
5. Configuración del proyecto > Tus apps > Web (</>): registra la app y vincúlala a Hosting. No copies claves: la app las lee sola.
6. Las reglas ya permiten registro abierto: no hay que agregar correos.
7. Doble clic en `publicar.cmd`. La primera vez pide iniciar sesión y elegir el proyecto.
8. Comparte tu dirección `.web.app`.
9. En el celular (Chrome): menú > Instalar aplicación.

## Publicar desde el celular
En shell.cloud.google.com:

    git clone -b pwa https://github.com/LuisDavid10/Dinova.git
    bash Dinova/publicar.sh

## Probar sin Firebase
`npm run build`, luego `npx serve dist` y abre la dirección con `?demo`.

## Arquitectura
| Archivo | Qué hace | Decisión |
|---|---|---|
| js/app.js | Pantalla | Sin framework: menos que instalar y aprender |
| js/logica.js, js/sat.js | Cálculos | Funciones puras, fáciles de probar |
| js/lectores.js | XML, PDF, foto | Todo en tu dispositivo |
| js/datos.js | Firestore o demo | Misma interfaz para los dos |
| sw.js | Sin conexión | Red primero, copia si no hay internet |

Datos en `usuarios/{uid}/{movimientos,cuentas,deudas,metas,recurrentes,ajustes}`.

## Privacidad
- Cualquiera puede registrarse; con correo verificado, cada quien ve solo lo suyo.
- Quien administra el proyecto de Firebase sí puede ver todos los datos desde la consola.
- Las fotos y PDF no se guardan ni se envían.
- El texto que registras sí se guarda en Firestore (Google).
- App Check (opcional): crea una clave reCAPTCHA v3, ponla en `js/config.js`, publica y actívalo en la consola.
- El respaldo exportado trae tus datos en claro: guárdalo bien y no lo subas a GitHub.

## Límites
- Las confirmaciones solo anotan fecha y lugar: no mueven dinero ni cambian el saldo de tus cuentas.
- Los recordatorios se ven al abrir la app; no hay notificaciones.
- Registrar un abono o una cuenta no mueve dinero ni cambia otros saldos.
- La primera lectura de foto descarga unos 6 MB; sin conexión funciona solo después de usarla una vez.
- El simulador SAT es aproximado: no calcula exenciones, subsidio, pagos provisionales ni IVA acreditable. El tope de deducciones se simplifica a 15%.
