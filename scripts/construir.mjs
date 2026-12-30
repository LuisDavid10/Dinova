// Copia solo lo publicable a dist/.
import { rmSync, mkdirSync, cpSync } from 'node:fs';
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist');
for (const f of ['index.html','estilos.css','manifest.webmanifest','sw.js','js','vendor','iconos','demo']) cpSync(f, 'dist/' + f, { recursive: true });
console.log('dist/ lista');
