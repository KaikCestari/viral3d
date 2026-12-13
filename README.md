# Viral3D

Estúdio open source que transforma um tema em um vídeo vertical em 3D, pronto para Reels, TikTok e Shorts.
Você escreve "Por que o céu é azul?" e os agentes fazem o resto: pesquisa com fontes, ganchos, roteiro,
storyboard, narração, legendas sincronizadas, direção de cena e a animação 3D.

- **Grátis e sem limite.** Não há plano nem cobrança. Licença [MIT](LICENSE).
- **Roda com a sua IA.** As skills usam o Claude Code ou o Codex (ChatGPT) já logado no seu computador.
  O login da IA nunca passa pelo site.
- **Você escolhe o modelo.** Cada vídeo pode rodar numa IA diferente (Fable, Opus, Sonnet, Haiku, ChatGPT
  ou um modelo que você digita), e o painel tem uma IA padrão para os demais.
- **Agentes prontos.** Pesquisa, ganchos, roteiro, storyboard, texto do post, narração, legendas, direção
  de cena e animação 3D funcionam de fábrica, encadeados ou um por um.

Stack: Next.js 16 (App Router) · SQLite nativo do Node (`node:sqlite`) · Remotion + three.js ·
Whisper (transformers.js) · voz neural. Sem conta, sem nuvem, sem chave de API.

---

## Instalar em 4 passos

O jeito mais fácil é o app pronto. Não precisa de terminal, de conta nem de configurar nada.

**1. Baixe o instalador do seu sistema** em [viral3d.agencytera.me](https://viral3d.agencytera.me/#instalar)
ou na página de [Releases](https://github.com/KaikCestari/viral3d/releases).

![Página de download com os instaladores para Windows, macOS e Linux](docs/readme/1-baixar.jpg)

| Sistema | O que fazer com o arquivo |
|---|---|
| Windows | Dois cliques no `.exe`. Na tela azul do SmartScreen: **Mais informações › Executar assim mesmo** |
| macOS | Abra o `.dmg` e arraste para Aplicativos. Na primeira vez: **Ajustes › Privacidade e Segurança › Abrir Mesmo Assim** |
| Linux | `chmod +x Viral3D-*.AppImage` e dois cliques (ou use o `.deb` / `.rpm`) |

**2. Tenha uma IA logada no computador.** O Viral3D usa a sua assinatura do Claude ou do ChatGPT; basta uma:

```bash
npm i -g @anthropic-ai/claude-code && claude     # Claude Code
npm i -g @openai/codex && codex                  # ou o Codex (ChatGPT)
```

**3. Abra o app, escreva o tema e escolha o modelo.** Na primeira vez ele instala sozinho o estúdio de vídeo
(voz, legendas, Three.js, ícones e renderizador); leva alguns minutos e não pede nada.

![Tela de novo vídeo: tema, modelo, estilo e voz](docs/readme/3-tema.jpg)

**4. Espere o vídeo ficar pronto** e baixe o MP4 ou mande postar. Cada etapa (pesquisa, ganchos, roteiro,
narração, legendas, direção de cena e animação) aparece no estúdio e pode ser refeita.

![Estúdio com todas as etapas aprovadas e o vídeo final](docs/readme/4-pronto.jpg)

### Crie o seu próprio modelo

Além dos modelos prontos, em **Modelos › Crie seu modelo** você conversa com a IA, conta como é o vídeo que
quer fazer sempre (o nicho, o tom, uma referência) e ela monta o modelo. Ele fica salvo e aparece na hora de
criar um vídeo.

![Conversa que cria um modelo, com o cartão do modelo ao lado](docs/readme/5-modelo.jpg)

### Senha (opcional)

Sozinho no seu computador, o painel não precisa de senha. Para proteger, vá em **Conta › Acesso** e defina
uma: ela fica guardada com hash na pasta de dados, sem editar arquivo nenhum.

---

## Começar pelo código

Requisitos: **Node 22.13+** e o **Claude Code** ou o **Codex** instalado e logado neste computador.

```bash
git clone https://github.com/KaikCestari/viral3d.git
cd viral3d
./instalar.sh        # Windows: instalar.bat
npm start            # http://127.0.0.1:3000
```

O `instalar.sh` já deixa tudo pronto no seu terminal: dependências, o app montado e o estúdio de vídeo
(voz neural, Whisper, Remotion, Three.js, a biblioteca de ícones e o navegador do render). Para refazer só
essa última parte: `node public/agent.mjs preparar`.

Não tem banco para configurar: o `npm start` sobe o painel **e o agente** juntos, e tudo
fica na pasta `dados/` (banco SQLite, narrações, vídeos e contas). Para fazer backup, copie essa pasta.

Desenvolvimento: `npm install && npm run dev`.

### Contas

- **Primeira vez:** a tela de entrar pede para **criar a conta** (nome, e-mail e senha). Quem cria é o
  dono do estúdio. Antes disso, o app só atende este computador (`127.0.0.1`).
- **Depois:** entra-se com e-mail e senha; a sessão fica salva no navegador (um ano no app, 30 dias num servidor).
- **Equipe:** o dono adiciona e tira pessoas em **Conta › Equipe**; cada uma entra com o próprio e-mail e senha.
- **Esqueci a senha:** aparece na tela de entrar só no próprio computador. Num servidor, o dono troca a
  senha de quem esqueceu; se o dono esquecer, a `VIRAL3D_SENHA` abre o painel como ele (ou apague `dados/contas.json`
  para criar a conta de novo).
- As contas ficam em `dados/contas.json`, com a senha só como hash (scrypt).
- **Servidor/VPS ou rede:** crie a conta antes (ou defina `VIRAL3D_SENHA`, que passa a ser pedida para criar a
  primeira conta) e rode `npm run start:rede` (escuta em `0.0.0.0`; ele se recusa a subir sem isso). Com Docker:
  ```bash
  docker build -t viral3d .
  docker run -p 3000:3000 -e VIRAL3D_SENHA=troque-isto -v viral3d-dados:/app/dados viral3d
  ```
  Use HTTPS na frente (Caddy, Nginx, Cloudflare Tunnel) e defina `NEXT_PUBLIC_SITE_URL`.

### Abrir o painel no celular

O painel funciona no navegador do celular; o computador continua fazendo o trabalho (IA, voz e render).
Nos dois jeitos abaixo, **crie a sua conta antes**, abrindo o painel no próprio computador.

- **Na mesma rede Wi-Fi:** rode `npm run start:rede` e abra `http://<IP do computador>:3000` no celular
  (o IP aparece em `ip addr` no Linux, `ipconfig` no Windows ou nos ajustes de rede do macOS).
- **De qualquer lugar:** deixe o `npm start` rodando e abra um túnel para ele, por exemplo com o
  [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/):
  ```bash
  cloudflared tunnel --url http://127.0.0.1:3000
  ```
  Ele mostra um endereço `https://….trycloudflare.com`; abra no celular e entre com e-mail e senha.

> Pelo túnel, a tela de criar conta e o "Esqueci a senha" ficam fechados: os dois só funcionam no próprio computador.

O app desktop não aceita acesso de fora: ele só atende a própria janela.

### IA em outro computador

Se o Viral3D roda num servidor sem o Claude Code/Codex, desligue o agente de lá (`VIRAL3D_AGENT=off`) e,
no computador que tem a IA, rode o comando de **Painel → Conectores → Computador → Usar a IA de outro
computador**:

```bash
curl -fsSL https://seu-servidor/agent.mjs -o viral3d.mjs
node viral3d.mjs connect --url https://seu-servidor --token <chave>
```

Ele fica em segundo plano (systemd, launchd ou tarefa agendada no Windows), volta sozinho ao ligar e se
atualiza a partir do servidor: quando o painel é atualizado, o agente percebe no próximo sinal de vida e
baixa a versão nova. Comandos: `node ~/.viral3d/viral3d.mjs status | logs | selftest | stop`.

---

## App desktop (Linux, Windows e macOS)

O mesmo Viral3D como programa instalado: abre numa janela própria, sem terminal e **sem precisar do Node**
(ele vem dentro do app). Você só precisa do Claude Code ou do Codex instalado e logado neste computador.

Baixe na página de [Releases](https://github.com/KaikCestari/viral3d/releases):

| Sistema | Arquivo | Como instalar |
|---|---|---|
| Linux | `Viral3D-…-linux-x86_64.AppImage` | `chmod +x` no arquivo e abra. Também há `.deb`, `.rpm` e `.tar.gz` |
| Windows | `Viral3D-…-win-x64.exe` | Dois cliques. Instala só para o seu usuário, sem pedir administrador |
| macOS | `Viral3D-…-mac-arm64.dmg` (Apple Silicon) ou `-x64.dmg` (Intel) | Arraste para Aplicativos |

Os instaladores ainda não têm assinatura digital, então o sistema pede uma confirmação na primeira vez:

- **Windows:** na tela do SmartScreen, clique em **Mais informações › Executar assim mesmo**.
- **macOS:** abra uma vez, vá em **Ajustes do Sistema › Privacidade e Segurança** e clique em **Abrir Mesmo
  Assim** (ou rode `xattr -dr com.apple.quarantine /Applications/Viral3D.app`).

O que muda em relação ao `npm start`:

- **Dados** ficam na pasta do usuário, não na pasta do programa: `~/.local/share/Viral3D` (Linux),
  `%LOCALAPPDATA%\Viral3D` (Windows) ou `~/Library/Application Support/Viral3D` (macOS). Dentro dela,
  `dados/` tem o banco, as narrações e os vídeos (é a mesma `dados/` do `npm start`: para trazer o que você
  já fez, copie a pasta para lá com o app fechado). Desinstalar não apaga nada disso.
- **Configuração** opcional (senha, chaves das redes) fica no `config.env` da mesma pasta, no lugar do
  `.env.local`. Abra por **Arquivo › Abrir configuração** (no Windows e no Linux, `Alt` mostra o menu).
- **Endereço local** é `http://127.0.0.1:3939`. É ele que vai no redirect das APIs das redes.
- **Fechar a janela fecha tudo**: o painel, o agente e o que ele estiver rodando. Se houver etapa em
  andamento ou postagem agendada, o app avisa antes. Postagens agendadas só saem com o app aberto.
- **Atualizações:** o app confere ao abrir e a cada 6 horas enquanto fica aberto. No Windows e no AppImage, o app avisa quando sai uma versão nova, baixa, confere o
  SHA-256 (arquivo `SHA256SUMS` da Release) e reinicia nela. No macOS, no `.deb`, no `.rpm` e no `.tar.gz`
  ele abre a página de download: instale por cima. `VIRAL3D_NO_UPDATE=1` desliga a verificação.

### Montar os instaladores

```bash
npm install
npm run desktop         # monta o servidor e abre o app, sem instalar
npm run desktop:dist    # gera os instaladores deste sistema em dist-desktop/
```

Cada sistema gera os seus instaladores (Linux no Linux, Windows no Windows, macOS no macOS). No Linux, o
`.deb` e o `.rpm` precisam de ferramentas extras; se faltarem, o comando avisa e gera só o AppImage e o
`.tar.gz`. O workflow
`.github/workflows/desktop.yml` monta os três e publica numa Release quando você cria uma tag `v*`.
O app é o Electron (`desktop/main.cjs`) abrindo o mesmo servidor do Next em `127.0.0.1`; o servidor e o
agente rodam no Node que vem dentro do Electron.

---

## Como funciona

```
painel (Next.js)  ──fila (SQLite)──▶  agente (public/agent.mjs, sobe com o app)
      ▲                                         │  Claude Code / Codex  → texto e direção de cena
      │                                         │  voz neural / Piper   → narração
      ├──── andamento (%, recado) ◀─────────────┤  Whisper              → legendas
      └──── resultado (video_steps) ◀───────────┴  Remotion + three.js  → vídeo
```

1. No estúdio do vídeo, **Executar** cria uma tarefa na fila.
2. O agente pede a próxima tarefa. É nessa hora que o painel decide a IA, o modelo e o esforço dela
   (veja abaixo), então trocar a IA vale para tudo o que ainda não começou.
3. O agente roda a ferramenta certa numa pasta vazia, sem acesso a arquivos nem comandos da máquina (só
   busca na web, na pesquisa). Enquanto roda, avisa o painel do andamento: um recado curto ("gravando a
   narração", "renderizando o vídeo") e, no render, a porcentagem.
4. O site confere o formato, salva e anota qual modelo respondeu. No modo **sem perguntas**, cada etapa
   concluída chama a seguinte.

Se você apagar o vídeo ou a tarefa passar do tempo, o agente percebe no aviso seguinte e para o que
estava rodando.

### Os agentes (skills)

| Etapa | O que faz | Onde roda |
|---|---|---|
| Pesquisa | Busca o tema na web e guarda a fonte de cada fato | Claude Code / Codex |
| Ganchos | Três aberturas para os 2 primeiros segundos | Claude Code / Codex |
| Roteiro | Texto narrado com tempo por cena | Claude Code / Codex |
| Storyboard | O que cada cena mostra, no estilo escolhido | Claude Code / Codex |
| Texto do post | Legenda, hashtags e clima da trilha | Claude Code / Codex |
| Narração | Voz neural (14 vozes em pt-BR, 9 idiomas); reserva local com Piper. Opcional: vozes da sua conta ElevenLabs | computador |
| Legendas | Tempo de cada palavra, pelo Whisper | computador |
| Direção de cena | Monta cada cena peça por peça, no tempo exato da narração | Claude Code / Codex |
| Animação 3D | Renderiza as cenas em 1080×1920, com narração e legendas (Remotion) | computador |

Ganchos, roteiro, storyboard e texto do post podem ser corrigidos à mão no estúdio. Ao salvar, o painel
avisa quais etapas já feitas dependem da que mudou e precisam ser refeitas; nada é refeito sozinho.

A animação não executa código gerado pela IA: a **direção de cena** preenche um vocabulário fixo de
peças (`SceneGraph` em `src/lib/scene-graph.ts`) e o renderizador em `public/agent-render/` só desenha.
Primeira vez: instala o Remotion e baixa o navegador interno dele (~100 MB). Sem placa de vídeo, leva
~20 s por segundo de vídeo.

### Escolher a IA e o modelo

Ao criar um vídeo você escolhe quem escreve as etapas de texto e a direção de cena. Dá para trocar depois
no estúdio; a troca vale para as etapas que ainda não começaram.

| Escolha | O que roda | Para quê |
|---|---|---|
| Automático | A IA padrão do painel | — |
| Claude Code | `claude` com o modelo padrão da sua conta | — |
| Claude Fable 5.2 | `claude --model fable` | O mais capaz: melhor roteiro e direção de cena. Mais lento |
| Claude Opus 5.5 | `claude --model opus` | Equilíbrio entre qualidade e velocidade |
| Claude Sonnet 5.5 | `claude --model sonnet` | Rápido, bom para o dia a dia |
| Claude Haiku 5.5 | `claude --model haiku` | O mais rápido e leve |
| ChatGPT (Codex) | `codex exec` com o modelo padrão da sua conta | — |
| Modelo digitado | `claude --model <nome>` ou `codex exec -m <nome>` | Qualquer modelo da sua conta |

- **IA padrão do painel:** vale para os vídeos em "Automático". Sem nenhuma escolha, o painel usa o
  programa que o seu computador tiver (Claude Code primeiro). A postagem pelo navegador usa o programa da
  IA padrão, sempre com o modelo padrão dele.
- **Modelo digitado:** letras, números, `.`, `-`, `_` e `[ ]`, sem espaços (até 60 caracteres). Tem que
  ser um nome que o seu `claude --model` ou `codex exec -m` aceite.
- **Esforço:** a direção de cena roda sempre no esforço alto. As outras etapas de texto rodam no alto no
  modo **caprichado** e no médio no modo **rápido** (`claude --effort`; o Codex usa o esforço padrão dele).
- **Programa não instalado:** se a IA escolhida é de um programa que o computador não tem, a etapa roda no
  que estiver instalado, com o modelo padrão, e o registro do painel avisa.
- **Modelo que não existe na conta:** a etapa falha com um aviso que cita o modelo; escolha outra IA e
  rode de novo.
- **Qual modelo respondeu:** cada etapa guarda o modelo informado pelo próprio programa (por exemplo
  `claude-sonnet-5-5`), mesmo quando a escolha foi "o padrão".

### Render

- **Linux:** o agente tenta os modos de vídeo nesta ordem até um funcionar: `angle-egl` (placa de vídeo),
  `vulkan`, `angle` e, por último, `swangle` (por software, sempre funciona, mais lento). No Windows e no
  macOS: `angle`, depois `swangle`. Os formatos 2D usam direto o `swangle`.
- **Forçar um modo:** se você já sabe qual funciona na sua máquina, defina `VIRAL3D_GL` no `.env.local`
  (`angle`, `angle-egl`, `egl`, `vulkan`, `swangle` ou `swiftshader`) e o agente usa só ele. No agente
  de outro computador, o mesmo ajuste é `node viral3d.mjs connect … --gl <modo>` (`--gl auto` desfaz).
- **Tempo:** uma etapa de texto que passe de 20 minutos, ou um render que passe de 90, é dado como perdido
  e pode ser rodado de novo.

### Formatos

| Formato | Como fica | Render |
|---|---|---|
| Explicativo 3D | Maquetes 3D no estilo escolhido, cena a cena | 3D (mais lento) |
| Falante 3D | O próprio assunto ganha olhos e boca e fala com você ("Eu sou o seu fígado...") | 3D |
| Vlog 3D | Um bonequinho 3D vive o tema num "um dia na vida", falando com a câmera | 3D |
| Lista em cards | Lista narrada rápida com um celular 3D que mostra a interface do que é dito (lista, conversa, busca, notificações, ajustes, gráfico, chamada, terminal), ícones em peças 3D (Three.js), contador em anel e a fala escrita na tela | 3D leve |

O formato muda o roteiro, o storyboard e as cenas que a IA descreve. Todos os formatos são 3D; os antigos em 2D (edit, historinha e top lista) saíram do app, e os vídeos já feitos com eles continuam abrindo.

### Criativos (post, carrossel e story)

Em **Painel › Criativos** você escreve o tema, escolhe o formato (post 4:5, carrossel de 5 a 7 páginas ou story
9:16), a cor e o seu @. A IA do seu computador escreve as páginas e a legenda, e o renderizador desenha cada
página em PNG com as mesmas peças dos vídeos em cards: ícone em relevo 3D, celular 3D com a tela do que é dito e
mostrador de número. As imagens ficam na própria tela para baixar.

Nos formatos 3D a IA também pode usar **personagens** (`kind: "personagem"`): bonequinhos montados com as
peças do estilo (menino, menina, adulto, vovó, cientista, chef, astronauta, robô, dino) que acenam, apontam,
andam, comemoram, pensam, dançam e falam. A boca abre e fecha com os tempos de cada palavra da narração
(`three/fala.js`), sem análise de áudio. Qualquer prop ou modelo com `motion: "falar"` ganha olhos e boca.

**Som:** todo vídeo sai com trilha e efeitos sonoros gerados por síntese (`scripts/gerar-sons.mjs`, sem licença
de terceiros). A trilha é escolhida pelo clima que a etapa do post sugere, abaixa sozinha sob a narração e os
efeitos (whoosh, pop, ding...) caem nos cortes e nas entradas. Para trocar uma trilha, substitua o mp3 em
`public/agent-render/sons/` e rode `node scripts/render-preview.mjs manifest`.

### Painel

- **Pipeline**: novo vídeo (tema, formato, estilo com exemplo, voz, IA, modo) e a linha de produção, com
  o andamento de cada etapa.
- **Biblioteca**: vídeos prontos e em produção.
- **Fluxo**: postar agora ou agendar no Instagram, Facebook, TikTok e YouTube.
- **Voz**: catálogo com amostras e voz padrão; o roteiro sai no idioma da voz. Também conecta a ElevenLabs:
  cole a chave da API (ou defina `ELEVENLABS_API_KEY` no `.env.local`/`config.env`) e as vozes da conta,
  inclusive as clonadas, entram no catálogo. A chave fica só no banco local e vai para o agente apenas na hora
  de gravar; cada narração gasta créditos da sua conta, e se a ElevenLabs falhar a etapa dá erro em vez de
  trocar de voz sozinha.
- **Conectores**: computador (Claude Code/Codex, troca de IA), navegador local, narração e redes sociais.
- **Perfis** e **Configurações** (nome, acesso e onde ficam os dados).

### Postar pelo navegador local (padrão)

Em **Conectores → Navegador**, o Viral3D abre um Chrome/Chromium próprio, com perfil guardado em
`dados/agente/navegador`. Você entra no Instagram, TikTok, YouTube e Facebook uma vez. Na hora de postar,
o Claude Code (via Playwright MCP) ou o Codex controla essa janela: envia o vídeo, cola a legenda e
publica, com tudo visível. Não precisa de app de desenvolvedor nem de endereço público.

> Automatizar postagens vai contra os termos de algumas redes e pode levar a bloqueio da conta.
> Use por sua conta e risco, ou troque para **APIs oficiais** na mesma tela.

### Redes sociais pelas APIs oficiais (opcional)

Cada rede precisa de um app de desenvolvedor seu (chaves no `.env.local`; redirect
`<seu endereço>/api/social/<meta|tiktok|youtube>/callback`). Depois é só clicar em **Conectar**.
O app publica os agendados sozinho, a cada minuto. Instagram e Facebook baixam o vídeo por um link
assinado, então precisam do app num endereço público (`NEXT_PUBLIC_SITE_URL`). Sem auditoria, o TikTok posta só como privado e o YouTube sobe como
privado; a Meta exige revisão do app para outras contas.

### Segurança

- Sem senha, o app não aceita conexões de fora deste computador. Com senha, tudo passa por ela, menos o
  agente (chave em `dados/segredo-local`) e links de mídia assinados com validade.
- Tokens das redes ficam só no banco local e nunca vão para o navegador.
- As IAs rodam numa pasta vazia, sem acesso aos seus arquivos nem a comandos (só busca na web, na pesquisa).

---

## Licenças de terceiros

- **Remotion**: gratuito para pessoas e empresas de até 3 funcionários; acima disso, veja
  [remotion.dev/license](https://www.remotion.dev/license).
- **Voz neural**: usa o serviço de leitura em voz alta da Microsoft de forma não oficial; pode mudar ou
  parar. Se falhar, a narração cai para o Piper (local).
- **Vídeos de exemplo** em `public/videos/` e amostras de voz em `public/voices/`: material de demonstração.

## Contribuir

Issues e pull requests são bem-vindos. Antes de abrir um PR: `npx tsc --noEmit` e `npx eslint src desktop scripts`.
