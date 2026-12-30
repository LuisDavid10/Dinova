// Copia solo lo publicable a dist/.
import { rmSync, mkdirSync, cpSync, readFileSync } from 'node:fs';
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist');
for (const f of ['index.html','estilos.css','manifest.webmanifest','sw.js','js','vendor','iconos','demo']) cpSync(f, 'dist/' + f, { recursive: true });
console.log('dist/ lista');
if (readFileSync('firestore.rules','utf8').includes('tu-correo@gmail.com')) console.log('AVISO: pon los correos reales en firestore.rules y vuelve a publicar.');
