#!/usr/bin/env bash
# Viral3D — instalação em Linux e macOS.
set -e
cd "$(dirname "$0")"

need() { command -v "$1" >/dev/null 2>&1; }
if ! need node; then
  echo "✕ Instale o Node.js 22.13 ou mais novo: https://nodejs.org" && exit 1
fi
major=$(node -p "process.versions.node.split('.').map(Number).reduce((a,b,i)=>i===0?b*1000:i===1?a+b:a)")
if [ "$major" -lt 22013 ]; then
  echo "✕ Seu Node é $(node -v). O Viral3D precisa do 22.13 ou mais novo: https://nodejs.org" && exit 1
fi

echo "› Instalando dependências…"
npm install --no-fund --no-audit
[ -f .env.local ] || cp .env.example .env.local
echo "› Montando o app…"
npm run build

# voz, legendas e renderizador (Remotion, Three.js, ícones e o navegador que desenha os quadros): instalados
# agora, para o primeiro vídeo não esperar por eles
echo "› Preparando o estúdio de vídeo (alguns minutos, só desta vez)…"
VIRAL3D_HOME="${VIRAL3D_DATA:-$PWD/dados}/agente" node --no-warnings public/agent.mjs preparar \
  || echo "! Não deu para preparar tudo agora; o app termina sozinho quando abrir."

if ! need claude && ! need codex; then
  echo
  echo "! Nenhuma IA encontrada. Instale e faça login em uma delas:"
  echo "    Claude Code: npm i -g @anthropic-ai/claude-code && claude"
  echo "    Codex:       npm i -g @openai/codex && codex"
fi
echo
echo "✓ Pronto. Para abrir:  npm start   →  http://127.0.0.1:3000"
