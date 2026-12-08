# Viral3D em servidor. Exige VIRAL3D_SENHA (o painel fica aberto para a rede).
# docker build -t viral3d . && docker run -p 3000:3000 -e VIRAL3D_SENHA=troque -v viral3d-dados:/app/dados viral3d
# A IA (Claude Code/Codex) normalmente roda no seu computador: use o comando "connect" mostrado em Painel → Computador.
FROM node:22-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 VIRAL3D_DATA=/app/dados
# bibliotecas do Chrome usado pelo renderizador 3D (Remotion)
RUN apt-get update && apt-get install -y --no-install-recommends \
      libnss3 libdbus-1-3 libatk1.0-0 libgbm1 libasound2 libxrandr2 libxkbcommon0 libxfixes3 libxcomposite1 libxdamage1 libatk-bridge2.0-0 libcups2 libpango-1.0-0 libcairo2 ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY . .
RUN npm run build
VOLUME /app/dados
EXPOSE 3000
CMD ["npm", "run", "start:rede"]
