@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Instala Node 22 o mas nuevo: https://nodejs.org & pause & exit /b 1)
node -e "process.exit(+process.versions.node.split('.')[0]>=22?0:1)" || (echo Necesitas Node 22 o mas nuevo & pause & exit /b 1)
call npm test || (echo Fallaron las pruebas & pause & exit /b 1)
call npm run build || (pause & exit /b 1)
call npx -y firebase-tools@latest login || (pause & exit /b 1)
if not exist .firebaserc (call npx -y firebase-tools@latest use --add) || (pause & exit /b 1)
call npx -y firebase-tools@latest deploy --only hosting,firestore:rules || (pause & exit /b 1)
echo Listo.
pause
