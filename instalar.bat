@echo off
rem Viral3D - instalacao no Windows.
cd /d "%~dp0"
where node >nul 2>nul || (echo Instale o Node.js 22.13 ou mais novo: https://nodejs.org & pause & exit /b 1)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)" || (echo Seu Node e antigo. Instale o 22.13 ou mais novo: https://nodejs.org & pause & exit /b 1)
echo Instalando dependencias...
call npm install --no-fund --no-audit || (pause & exit /b 1)
if not exist .env.local copy .env.example .env.local >nul
echo Montando o app...
call npm run build || (pause & exit /b 1)
where claude >nul 2>nul || where codex >nul 2>nul || (
  echo.
  echo Nenhuma IA encontrada. Instale e faca login no Claude Code ou no Codex:
  echo   npm i -g @anthropic-ai/claude-code   e depois   claude
  echo   npm i -g @openai/codex               e depois   codex
)
echo.
echo Pronto. Para abrir: npm start  e acesse http://127.0.0.1:3000
pause
