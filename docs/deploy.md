# Implantação

Roteiro para colocar a Cruzadinha no ar e mantê-la, com custo zero. Nenhum valor real entra neste arquivo: tudo entre `<...>` é um marcador que você troca pelo seu valor **só** no painel do provedor ou no terminal, nunca num arquivo versionado.

Como as versões funcionam (o que cada tipo de commit faz, como lançar, como reverter): [docs/versionamento.md](versionamento.md).

## Índice

1. [Visão geral](#1-visão-geral)
2. [Contas](#2-contas)
3. [Banco: Neon](#3-banco-neon)
4. [Segredo do repasse](#4-segredo-do-repasse)
5. [API: Render](#5-api-render)
6. [Site: Cloudflare Pages](#6-site-cloudflare-pages)
7. [Primeiro deploy](#7-primeiro-deploy)
8. [Contas e cadastro](#8-contas-e-cadastro)
9. [Verificação](#9-verificação)
10. [Lançamento e publicação automática](#lançamento-e-publicação-automática)
11. [Reversão](#reversão)
12. [Coleta diária](#coleta-diária)
13. [Segredo vazado](#segredo-vazado)
14. [Limites do plano gratuito](#limites-do-plano-gratuito)
15. [Servidor dormindo](#servidor-dormindo)

## 1. Visão geral

```text
navegador ──▶ Cloudflare Pages (<projeto>.pages.dev)
                ├─ arquivos do site (estáticos)
                └─ /api/*  ──▶ Pages Function (repasse) ──▶ Render: API (<serviço>.onrender.com)
                                                                   └──▶ Neon: Postgres (us-east-1)
GitHub Actions ──▶ coleta diária (direto no Neon), lançamento de versões e publicação
```

- O navegador só fala com o endereço do site. A Function repassa `/api/*` à API com um **segredo do repasse** e o IP real de quem acessa; a API recusa (`403`) qualquer pedido sem esse segredo, exceto `/api/health` e `/api/live`.
- No plano free a API dorme depois de 15 minutos sem pedido, e o repasse não consegue acordá-la (veja [Servidor dormindo](#servidor-dormindo)). Um ping externo em `/api/live` a cada 5 minutos a mantém acordada.

Onde fica cada valor:

| Lugar                         | Nome                                                                                                            | Tipo     | Conteúdo                                                                                                         |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------- |
| Render                        | `DATABASE_URL`                                                                                                  | secret   | string direta do Neon                                                                                            |
| Render                        | `PROXY_SECRET`                                                                                                  | secret   | segredo do repasse; obrigatório em produção (sem ele a API não sobe)                                             |
| Render                        | `REGISTRATION_ENABLED`                                                                                          | variável | `true` abre o cadastro; ausente ou `false` fecha                                                                 |
| Render                        | `CAPTCHA_ENABLED`                                                                                               | variável | `true` exige o captcha nos pedidos de e-mail; ausente vale `true` em produção, ver [Captcha](#captcha-turnstile) |
| Render                        | `TURNSTILE_SECRET_KEY`                                                                                          | secret   | chave secreta do widget do Turnstile; obrigatória com o captcha ligado                                           |
| GitHub (Actions variable)     | `VITE_TURNSTILE_SITE_KEY`                                                                                       | variável | chave pública do widget, lida no build do site (não é segredo)                                                   |
| Render                        | `RESEND_API_KEY`, `MAIL_FROM`, `APP_BASE_URL`                                                                   | secret   | e-mail do cadastro e da recuperação, ver [E-mail](#e-mail-confirmação-do-cadastro-e-recuperação-de-senha)        |
| Cloudflare Pages (Production) | `API_ORIGIN`                                                                                                    | variável | `https://<serviço>.onrender.com`                                                                                 |
| Cloudflare Pages (Production) | `PROXY_SECRET`                                                                                                  | secret   | o mesmo segredo do repasse                                                                                       |
| GitHub (Actions)              | ver [Lançamento e publicação automática](#lançamento-e-publicação-automática) e [Coleta diária](#coleta-diária) |          |                                                                                                                  |

## 2. Contas

Crie contas gratuitas, entrando com o GitHub, sem cadastrar cartão:

- Cloudflare: <https://dash.cloudflare.com>
- Render: <https://render.com>
- Neon: <https://neon.tech>
- UptimeRobot: <https://uptimerobot.com> (ping que mantém a API acordada; veja [Servidor dormindo](#servidor-dormindo))

Se algum provedor passar a exigir cartão, pare e reavalie antes de seguir.

## 3. Banco: Neon

1. Crie um projeto na região **AWS US East 1 (N. Virginia)**, a mesma da API.
2. Em **Connect**, copie a string de conexão **direta**: desligue "Connection pooling" (sem `-pooler` no host) e confira que termina com `sslmode=require`. A API usa conexões diretas; o pooler exigiria outra configuração do driver.
3. Guarde a string só no gerenciador de senhas até colá-la no Render e no GitHub.

Limites do plano gratuito: 0,5 GB de dados e 100 horas de computação por mês; o banco suspende depois de 5 minutos sem uso e acorda na próxima consulta.

## 4. Segredo do repasse

Gere um valor aleatório e cole direto nos painéis (Render e Pages), sem salvar em arquivo:

```sh
openssl rand -base64 48 | tr '+/' '-_' | tr -d '='
```

## 5. API: Render

1. **New → Blueprint**, escolha este repositório e a branch `main`. O Render lê o `render.yaml` da raiz (serviço `cruzadinha-api`, plano free, região Virgínia, Docker).
2. Preencha os valores pedidos: `DATABASE_URL` (string do Neon) e `PROXY_SECRET` (segredo do passo 4).
3. Ao criar, o Render publica a `main`. A API aplica as migrações ao subir; o deploy só termina quando o health check (`healthCheckPath: /api/live`, que não consulta o banco) responde.
4. Anote a URL do serviço (`https://<serviço>.onrender.com`).
5. Em **Settings → Deploy Hook**, copie a URL do hook (contém uma chave: trate como segredo).

> Nunca use o Postgres gratuito do próprio Render: ele é apagado 30 dias depois de criado.

## 6. Site: Cloudflare Pages

1. Crie o projeto por Direct Upload (sem integração com o Git, para não haver prévias de pull request ligadas à produção):

   ```sh
   npx wrangler@4.151.1 login
   npx wrangler@4.151.1 pages project create <projeto> --production-branch=main
   ```

2. No painel: **Workers & Pages → `<projeto>` → Settings → Variables and Secrets**, ambiente **Production**:
   - `API_ORIGIN` (texto): `https://<serviço>.onrender.com`;
   - `PROXY_SECRET` (secret): o segredo do passo 4.

   Deixe o ambiente **Preview** sem variáveis: assim nenhuma prévia fala com a API de produção.

### PWA e modo offline (feature 041)

O site é instalável e guarda a casca para abrir sem rede. Nada muda no deploy, só duas coisas a saber:

- `dist/sw.js` e `dist/manifest.webmanifest` saem do build (`vite-plugin-pwa`). O `public/_headers` os serve com `Cache-Control: no-cache`, para o navegador sempre perguntar se há versão nova; os arquivos com hash em `/assets/` seguem imutáveis.
- O service worker não guarda nada de `/api` e não assume a página: uma versão nova só vale depois de fechar todas as abas do site e abrir de novo, nunca no meio de uma partida. Para forçar o teste de uma versão, feche as abas e reabra.

## 7. Primeiro deploy

Feito **depois do merge** da feature 012 na `main` (o Render publica a `main`). Até os segredos do GitHub existirem, os workflows `Release` e `Deploy` terminam com um aviso, sem erro.

- **API**: publicada pelo Render ao criar o Blueprint (passo 5).
- **Site**: a partir da `main` atualizada:

  ```sh
  git switch main && git pull
  npm ci
  npm run build -w @cruzadinha/web
  cd apps/web
  npx wrangler@4.151.1 pages deploy dist --project-name=<projeto> --branch=main
  ```

Os deploys seguintes são automáticos: [Lançamento e publicação automática](#lançamento-e-publicação-automática).

## 8. Contas e cadastro

Desde a feature 013 não há convites: qualquer pessoa joga como visitante, e o cadastro pelo site fica atrás da chave `REGISTRATION_ENABLED`, **fechado por padrão**.

**Abrir ou fechar o cadastro.** No painel do Render, **`cruzadinha-api` → Environment**, crie ou mude `REGISTRATION_ENABLED` para `true` (aberto) ou `false` (fechado) e salve; o Render reinicia a API. O site lê a situação na API (`GET /api/auth/registration`), então não precisa de nova publicação. Qualquer outro valor impede a API de subir. A variável fica com `sync: false` no `render.yaml`, sem valor: assim a sincronização do Blueprint não desfaz o que foi escolhido no painel.

**Criar uma conta com o cadastro fechado.** Rode a CLI da sua máquina contra o banco de produção, com a string só no comando (o terminal remoto do Render é pago). A senha é pedida duas vezes, sem aparecer na tela, e nunca vai como argumento:

```sh
# o espaço no início evita gravar a linha no histórico na maioria dos shells (HISTCONTROL=ignorespace)
 read -rs DATABASE_URL && export DATABASE_URL
 NODE_ENV=production npm run cli -w @cruzadinha/api -- users create --email amigo@exemplo.com
 unset DATABASE_URL
```

`NODE_ENV=production` faz a CLI ignorar o `.env` local. O comando sai com `1` se o e-mail já tem conta (sem mudar nada) e com `2` para e-mail ou senha inválidos.

**Dar acesso de administração (feature 060).** Só a CLI designa quem é admin; nenhuma tela ou rota pública faz isso. Com a mesma `DATABASE_URL` do comando acima:

```sh
 NODE_ENV=production npm run cli -w @cruzadinha/api -- users set-admin --email dona@exemplo.com
 NODE_ENV=production npm run cli -w @cruzadinha/api -- users set-admin --email dona@exemplo.com --remove
 NODE_ENV=production npm run cli -w @cruzadinha/api -- users create --email dona@exemplo.com --admin
```

`set-admin` promove uma conta existente; `--remove` tira o acesso; `users create --admin` já cria a conta como admin. O papel vale no pedido seguinte, sem reiniciar a API nem entrar de novo. E-mail sem conta sai com `1` e não cria nada; e-mail inválido, com `2`. A conta com acesso vê o link "Administração" em `/conta` e esconde ou reordena as fontes em `/admin`; para as demais pessoas `/admin` é uma página "não encontrada".

### E-mail: confirmação do cadastro e recuperação de senha

Desde a feature 035 o cadastro só cria a conta depois de a pessoa abrir um link enviado ao e-mail, e quem esquece a senha recebe um link para redefini-la. Os e-mails saem pelo [Resend](https://resend.com) (plano grátis: 100 e-mails por dia e 3.000 por mês). Sem captcha: a proteção contra abuso é o limite persistido por endereço, por e-mail e um teto global por dia.

**Ordem do lançamento.** (1) Lançamento A (`shared` e API) com `REGISTRATION_ENABLED` ausente ou `false`; o site anterior segue funcionando, porque nunca chama as rotas novas. (2) Configure o Resend e as variáveis abaixo. (3) Lançamento B (o site). (4) Só então `REGISTRATION_ENABLED=true`. A recuperação de senha não depende dessa chave: atende contas que já existem (inclusive as criadas pela CLI).

**Resend e DNS.**

1. Crie a conta em <https://resend.com>, entrando com o GitHub, sem cartão.
2. Em **Domains**, adicione o domínio de envio (um subdomínio, como `mail.seudominio.com`, mantém o resto do DNS intocado) e crie, no DNS da Cloudflare, os registros que o Resend mostra, **todos com o proxy desligado ("DNS only")**:
   - **SPF**: um `TXT` e um `MX` do subdomínio de envio, como indicado pelo Resend;
   - **DKIM**: o `TXT` `resend._domainkey` com a chave pública;
   - **DMARC**: um `TXT` `_dmarc` com a política, por exemplo `v=DMARC1; p=none; rua=mailto:voce@seudominio.com` (comece com `p=none` e endureça depois de ver os relatórios).
3. Espere o domínio ficar **Verified** no painel do Resend.
4. Em **API Keys**, crie uma chave só com permissão de envio. Ela aparece uma vez: copie direto para o Render, nunca para o repositório, uma issue ou um chat. Uma chave exposta deve ser tratada como comprometida e rotacionada.

**Variáveis no Render** (**`cruzadinha-api` → Environment**; todas com `sync: false` no `render.yaml`, então a sincronização do Blueprint não desfaz o painel):

| Variável                        | Obrigatória          | Padrão | Conteúdo                                                                              |
| ------------------------------- | -------------------- | ------ | ------------------------------------------------------------------------------------- |
| `RESEND_API_KEY`                | para enviar e-mails  | —      | chave do Resend; sem ela as rotas que enviam e-mail respondem `503 email-unavailable` |
| `MAIL_FROM`                     | com `RESEND_API_KEY` | —      | remetente de um domínio verificado: `Cruzadinha <nao-responda@mail.seudominio.com>`   |
| `APP_BASE_URL`                  | com `RESEND_API_KEY` | —      | endereço público do site, `https`, sem barra final: `https://seusite.pages.dev`       |
| `EMAIL_RESEND_INTERVAL_SECONDS` | não                  | 60     | intervalo mínimo entre envios ao mesmo e-mail, inteiro de 30 a 3600                   |
| `EMAIL_PER_ADDRESS_DAILY_MAX`   | não                  | 5      | e-mails por destinatário por dia, inteiro de 1 a 20                                   |
| `EMAIL_DAILY_CEILING`           | não                  | 90     | teto global por dia, inteiro de 1 a 99 (mantenha abaixo dos 100 do plano grátis)      |
| `EMAIL_RECOVERY_RESERVE`        | não                  | 20     | as últimas vagas do teto, usadas só pela recuperação de senha; menor que o teto       |

Um valor inválido, ou `RESEND_API_KEY` sem `MAIL_FROM` e `APP_BASE_URL`, impede a API de subir (a mensagem diz qual variável). Em desenvolvimento, sem a chave, o link aparece no log da API.

**Cota e como ler a falha.** O teto global conta uma janela móvel de 24 horas, enquanto o Resend zera a cota diária à meia-noite UTC; por isso o teto interno nunca fica atrás do real. Quando o Resend responde `daily_quota_exceeded` ou `monthly_quota_exceeded`, a API grava a trava na tabela `email_send_block` e, até `blocked_until`, cadastro, reenvio e recuperação respondem `503 email-unavailable` sem chamar o Resend (o site mostra "Não foi possível enviar o e-mail agora. Tente novamente mais tarde.", sem citar cota). A tentativa que descobre a cota esgotada já tinha sido respondida; a trava vale da seguinte em diante. `rate_limit_exceeded` (pedidos por segundo) não cria trava. Para conferir:

```sql
SELECT blocked_until, reason FROM email_send_block;   -- linha vencida é ignorada
SELECT count(*) FROM rate_limit_attempts WHERE action = 'EMAIL_SENT' AND key_type = 'GLOBAL' AND created_at > now() - interval '24 hours';
```

Falhas de envio que não são cota aparecem só no log da API (`e-mail não enviado`, com o motivo, sem endereço nem token); a pessoa usa o reenvio. Para liberar a trava antes da hora (por exemplo, depois de subir de plano), apague a linha: `DELETE FROM email_send_block;`.

**Limpeza.** O passo `auth cleanup` do workflow `collect.yml` (duas vezes por dia, com o segredo `DATABASE_URL`) apaga pendências e tokens vencidos há mais de 7 dias e as contagens de tentativas dos limites (login, cadastro, buscas, envios) com mais de 2 dias. Manualmente: `node apps/api/dist/cli.mjs auth cleanup`.

**Crescimento de `rate_limit_attempts`.** A gravação dos limites (`reserve`) não apaga nada: só o `auth cleanup` acima limpa a tabela, que cresce sem teto (até 1800 linhas por hora por jogador ativo) se o `collect.yml` parar de rodar (segredo `DATABASE_URL` ausente, workflow desligado, ou o GitHub pausando agendamentos de repositório sem atividade há 60 dias). Confira de vez em quando, e sempre que a coleta ficar dias sem rodar:

```sql
SELECT count(*), min(created_at) FROM rate_limit_attempts;
```

Passou de cerca de 1 milhão de linhas, ou `min(created_at)` tem mais de 3 dias: reative o `collect.yml` (Actions → Coleta de puzzles → Enable workflow, ou `gh workflow enable collect.yml`) e rode `auth cleanup` à mão.

**x1 (feature 058).** O mesmo `auth cleanup` apaga os duelos expirados (abertos ou em andamento sem ninguém ter terminado, com o prazo vencido há mais de 7 dias) e os cancelados há mais de 30 dias; nunca os finalizados. Limites novos por endereço, em `defaultRateLimits`: criar duelo 10 por hora (e por conta), consultar código ou link 30 por hora, "Meus x1" 60 por hora. Teto de 5 duelos abertos por conta. Nenhuma variável de ambiente nova.

### Captcha (Turnstile)

Desde a feature 049, `POST /api/auth/register`, `resend-verification` e `forgot-password` exigem uma prova do [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) (plano grátis: até 20 widgets, verificações ilimitadas, 10 hostnames por widget). `verify-email` e `reset-password` ficam de fora: já exigem o token de uso único do e-mail. Um pedido sem prova válida responde `400 captcha-failed` antes de gastar qualquer limite ou o teto de e-mails.

| Variável                  | Onde             | Conteúdo                                                                                                                                                               |
| ------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CAPTCHA_ENABLED`         | Render           | `true` ou `false`. Ausente: `true` em produção, `false` fora. Com `true` a API só sobe com `TURNSTILE_SECRET_KEY` e `APP_BASE_URL`. Outro valor impede a API de subir. |
| `TURNSTILE_SECRET_KEY`    | Render           | Chave secreta do widget. Nunca no repositório, no site ou em log.                                                                                                      |
| `VITE_TURNSTILE_SITE_KEY` | GitHub variables | Chave pública do widget, usada no build do site. O site descobre se o captcha está ligado perguntando à API (`captchaRequired` em `GET /api/auth/registration`).       |

O `hostname` que a Cloudflare devolve precisa ser o de `APP_BASE_URL`: no painel do widget (**Cloudflare → Turnstile**, modo gerenciado ou invisível), liste o domínio do site entre os hostnames.

**Ordem do lançamento.**

1. No Render, defina `CAPTCHA_ENABLED=false` **antes** de publicar a versão que traz a feature. Em produção o padrão é `true`, e a API nova recusa subir sem a chave secreta (o Render manteria a versão anterior).
2. Publique API, `shared` e site; podem sair juntos, porque o site só mostra o desafio quando a API diz `captchaRequired: true`, e o site anterior segue funcionando contra a API nova com o captcha desligado.
3. Crie o widget no Turnstile, ponha `TURNSTILE_SECRET_KEY` no Render e `VITE_TURNSTILE_SITE_KEY` nas variáveis do GitHub, e republique o site (`gh workflow run deploy.yml -f web=ultima`).
4. Defina `CAPTCHA_ENABLED=true` no Render e reinicie. Uma aba aberta antes disso envia sem prova e vê o aviso para recarregar a página.

**Se a API não sobe.** A mensagem `TURNSTILE_SECRET_KEY: obrigatória com CAPTCHA_ENABLED=true` no log do Render quer dizer que a variável `CAPTCHA_ENABLED` não existe e o padrão de produção (`true`) valeu. Defina `CAPTCHA_ENABLED=false` (ou a chave secreta) e reinicie; o Render mantém a versão anterior no ar enquanto a nova falha.

**Proteção contra excesso de verificações.** A prova é conferida antes dos limites por endereço, então a API limita as verificações em andamento: no máximo 2 por endereço e 20 no total. Acima disso o pedido é recusado com o mesmo `captcha-failed` e a Cloudflare nem é chamada. Assim, um script com provas inventadas não faz a API segurar dezenas de chamadas de até 10 s nem esgota a cota da chave. As recusas por prova ausente ou por excesso aparecem no log só em nível `debug`; as recusas pela Cloudflare, em `warn` (só o motivo, nunca a prova).

**Saída de emergência.** Se o Turnstile falhar ou bloquear pessoas de verdade, defina `CAPTCHA_ENABLED=false` no Render e reinicie: a API deixa de exigir e de consultar a prova e o site não mostra mais o desafio, sem nova versão. A verificação é fail-closed: com o captcha ligado, uma queda do serviço da Cloudflare (ou mais de 10 s sem resposta) recusa os pedidos.

## 9. Verificação

Rode as verificações da seção 2 de [`specs/012-implantacao/quickstart.md`](../specs/012-implantacao/quickstart.md) e o fluxo da seção 3, agora com conta criada por `users create` (ou cadastro com a chave aberta) → jogar → outro aparelho. Confira também que uma janela anônima abre o calendário como visitante.

## Lançamento e publicação automática

Dois workflows fazem o trabalho; como as versões funcionam está em [docs/versionamento.md](versionamento.md).

- **Release** (`.github/workflows/release.yml`): a cada push na `main`, mantém o pedido de lançamento; quando ele é aceito, cria as tags `api-v*`/`web-v*` e as releases.
- **Deploy** (`.github/workflows/deploy.yml`): depois de cada CI verde na `main`, compara a última versão lançada de cada parte com a que está no ar (`/api/health` e `/version.json`) e publica só o que for diferente, primeiro a API (deploy hook do Render) e depois o site (Direct Upload no Pages). Na maioria das vezes termina em segundos com "nada a publicar".

### GitHub App de lançamento

O Release precisa de um token próprio: o que o token padrão do GitHub cria não dispara a CI, e o pedido de lançamento precisa passar pela CI como qualquer pull request.

1. **Settings (da sua conta) → Developer settings → GitHub Apps → New GitHub App**:
   - nome livre (por exemplo, `<seu-usuário>-cruzadinha-release`), URL da página inicial do repositório;
   - desmarque **Webhook → Active**;
   - **Repository permissions**: **Contents: Read and write** e **Pull requests: Read and write**; nada mais;
   - **Where can this GitHub App be installed?**: Only on this account.
2. Na página do App, **Generate a private key** (baixa um `.pem`) e anote o **Client ID**. Não abra o `.pem` num editor com assistente de IA ou extensões conectadas: copie direto para a área de transferência (`xclip -sel c < arquivo.pem`). Se o conteúdo vazar, gere outra chave e apague a antiga na mesma página.
3. **Install App** → só o repositório `cruzadinha`.
4. No repositório, **Settings → Secrets and variables → Actions** (sempre em **Repository**, veja abaixo):
   - variable `RELEASE_APP_CLIENT_ID`: o Client ID;
   - secret `RELEASE_APP_PRIVATE_KEY`: o conteúdo inteiro do `.pem`, com as linhas `BEGIN`/`END` (depois apague o arquivo local).
5. **Settings → Actions → General → Workflow permissions**: marque **Allow GitHub Actions to create and approve pull requests**.
6. Dispare o primeiro pedido de lançamento: `gh workflow run release.yml`.

### Secrets e variables da publicação

Em **Settings → Secrets and variables → Actions** (ou `gh secret set <nome>` / `gh variable set <nome>`, digitando o valor no prompt, nunca na linha de comando). Use **Repository secrets** e **Repository variables**, nunca os de **Environment**: nenhum workflow declara `environment:`, então um valor cadastrado num ambiente não chega a eles e o Deploy continua com "configuração ausente". Secret é o que dá acesso a algo (token, chave, URL com chave, string do banco); variable é o que pode ficar visível.

| Nome                                             | Tipo                | Conteúdo                                                                                             |
| ------------------------------------------------ | ------------------- | ---------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`                           | secret              | token só com a permissão de escrita do Pages (veja abaixo)                                           |
| `CLOUDFLARE_ACCOUNT_ID`                          | secret              | id da conta Cloudflare (**Account home**, ou na URL do painel: `dash.cloudflare.com/<account-id>/…`) |
| `RENDER_DEPLOY_HOOK_URL`                         | secret              | URL do deploy hook do Render (passo 5); contém uma chave                                             |
| `SITE_URL`                                       | variable            | endereço de produção com `https://` e sem hash: `https://<projeto>.pages.dev`                        |
| `CLOUDFLARE_PAGES_PROJECT`                       | variable            | só o nome do projeto (`<projeto>`), como aparece em **Workers & Pages**                              |
| `VITE_HELP_LETTER_LIMIT`, `VITE_HELP_WORD_LIMIT` | variable (opcional) | limites das ajudas; sem elas valem 4 e 2                                                             |

Sem essa configuração, o Deploy disparado por um merge termina com um aviso, sem erro.

O Deploy não acessa o banco: a API recebe o `DATABASE_URL` no Render (passo 5) e aplica as migrações ao subir. O secret `DATABASE_URL` do GitHub é só da [Coleta diária](#coleta-diária).

`SITE_URL` não é o endereço que o Wrangler mostra ao publicar (`https://<hash>.<projeto>.pages.dev`): esse aponta para um deploy específico e o hash muda a cada publicação. O Deploy lê `SITE_URL/api/health` e `SITE_URL/version.json` para saber o que está no ar, então precisa do domínio de produção. Se o subdomínio `<projeto>` já estava ocupado, a Cloudflare usa outro (por exemplo, `<projeto>-abc.pages.dev`): confira em **Workers & Pages → `<projeto>`**.

### Indexação nos buscadores (feature 048)

Só a landing (`/`) pode aparecer no Google; todas as outras páginas seguem com `X-Robots-Tag: noindex, nofollow` (`apps/web/public/_headers`, constitution VIII). O build usa `SITE_URL` (origem pública, sem barra final) para gerar `sitemap.xml`, com só a landing, e a linha `Sitemap` do `robots.txt`; sem `SITE_URL` o build avisa e sai sem os dois. O `robots.txt` não bloqueia o rastreio de propósito: o buscador precisa ler o `noindex` das outras páginas. O passo "Verificar" do Deploy confere que `/` não tem `X-Robots-Tag`, que `/calendario`, `/jogo/x` e `/conta` têm `noindex` e que o `sitemap.xml` lista a landing. Para pedir a indexação, abra a Search Console, adicione o site e envie `<SITE_URL>/sitemap.xml`. Localmente, `npm run build -w @cruzadinha/web` seguido de `SITE_URL=<origem> npm run check:build-output -w @cruzadinha/web` confere o `dist/`; os cabeçalhos só aparecem no Cloudflare Pages ou com `npx wrangler@4.151.1 pages dev apps/web/dist`.

**Token da Cloudflare**: **My Profile → API Tokens → Create Token → Create Custom Token**:

- dê um nome (por exemplo, `cruzadinha-deploy`); sem nome o botão de revisão fica bloqueado;
- no bloco de permissões, deixe o escopo em **Entire Account** (a sua conta, não "All accounts"), busque `Pages` e marque só a permissão de escrita do **Cloudflare Pages** (_Edit_), nada mais: o grupo **Developer Platform** fica com 1 marcada e os outros com 0; não use **Add policy** nem **Bulk Select**;
- sem filtro de IP (os runners do GitHub mudam de endereço); a validade é opcional, mas um token vencido faz o Deploy falhar até ser trocado;
- no resumo deve aparecer só a permissão do Pages. O token é mostrado uma vez: cole direto no secret.

### Por que o auto-deploy do Render fica desligado

O `render.yaml` declara `autoDeployTrigger: off`. Quem decide quando a API muda é o Deploy, só para versões lançadas e só depois da CI verde. Com o auto-deploy ligado, cada merge na `main` subiria a API, inclusive sem versão nova.

### Lendo uma falha

- **Release falhou**: veja o passo da release-please; o mais comum é o App sem permissão ou a opção do passo 5 desligada.
- **Deploy falhou em "Esperar o lançamento"**: o Release do mesmo commit falhou; corrija-o e rode `gh workflow run deploy.yml`.
- **"deploy hook: HTTP 4xx"**: hook regenerado ou serviço suspenso (veja os limites).
- **"a API não mostrou a versão … em 15 minutos"**: o deploy do Render falhou (migração ou health check); a versão anterior continua no ar. Veja **Events** e os logs no Render.
- **Falha no site**: veja o passo do Wrangler; o token pode ter expirado ou perdido a permissão.

## Reversão

Dois caminhos; nenhum desfaz migração de banco.

1. **Painel (mais rápido)**:
   - Render: **cruzadinha-api → Events** → deploy anterior → **Rollback**;
   - Cloudflare: **Workers & Pages → `<projeto>` → Deployments** → deploy anterior → **Rollback to this deployment**.
2. **Workflow** (publica mesmo que a versão já esteja no ar):

   ```sh
   gh workflow run deploy.yml -f api=<versão> -f web=atual
   ```

**A reversão vale até o próximo merge na `main`**: o Deploy publica de novo a última versão lançada. Lance logo uma versão de correção (por exemplo, revertendo o commit com defeito).

Migrações não são desfeitas. Toda migração segue a regra de compatibilidade de [docs/versionamento.md](versionamento.md#8-compatibilidade-entre-versões); se uma versão com defeito trouxe uma migração, a correção é uma migração nova, nunca uma alteração manual do banco.

## Coleta diária

O workflow **Coleta de puzzles** (`.github/workflows/collect.yml`) grava o puzzle do dia de cada fonte (O Globo, Cruzada Online, Cruzadas Brasil, Cruzadas Clube e a Casa, gerada) direto no Neon, às 00:01 e às 08:00 de Brasília, sem depender da API acordada.

Quando uma fonte falha, o workflow abre uma issue com o rótulo `fonte-quebrada` e o título `[Fonte] <nome> parou de coletar` (uma por fonte, sem repetir enquanto estiver aberta). A linha `Falhou em` traz o motivo e o detalhe, como `unavailable (lista: HTTP 403, desafio da Cloudflare)`. Feche a issue depois de corrigir a fonte. Para parar de coletar uma fonte, esconda-a em `/admin`: o log mostra `Escondida no painel: coleta pulada.` Limite de uso da fonte, banco fora do ar e segredo ausente não abrem issue; o workflow só fica vermelho.

1. Cadastre o secret `DATABASE_URL` (em **Repository secrets**) com a string do Neon, a mesma do Render. Sem ele, cada execução agendada termina em segundos com "coleta ignorada".
2. Rode à mão uma vez: `gh workflow run collect.yml` e confira o dia de hoje no calendário publicado.
3. Opcional: a variable `COLLECT_HISTORY_DAYS` (0 a 365, padrão 31) define quantos dias passados a coleta busca.

### Cruzada Casa (feature 064)

A coleta também gera a cruzada do dia da fonte **Casa** com o modelo da DeepSeek. O jogador vê só "Casa" e a dificuldade; o modelo aparece apenas no `/admin` e no log da coleta.

1. Cadastre o secret `DEEPSEEK_API_KEY` (em **Repository secrets**). Sem ele, a coleta escreve `[Casa] Pulado em <dia>: sem chave` e segue normalmente. A chave **nunca** vai para o Render: a API não gera.
2. Opcional: a variable `DEEPSEEK_MODEL` (padrão `deepseek-flash`) troca o modelo sem mudar código. O nome `deepseek-chat` foi descontinuado pela DeepSeek: se a variable ainda o usa, troque com `gh variable set DEEPSEEK_MODEL --body deepseek-flash` (só com a feature 068 já na `main`, porque ela desliga o raciocínio do modelo).
3. O passo da coleta já define `GENERATION_ENABLED: 'true'`. Fora do workflow o padrão é desligado (só `NODE_ENV=production` liga), para uma chave num `.env` local não gastar crédito.
4. Ligue a **Casa** no painel de fontes (ela nasce escondida, e a coleta pula fonte escondida), rode `gh workflow run collect.yml` e confira na aba **Casa** de `/admin` as respostas e dicas de hoje. Se não estiverem boas, descarte a cruzada ali mesmo.

No máximo 6 chamadas ao modelo por dia, somando as duas execuções e qualquer descarte. Créditos esgotados (`402`), chave ausente ou limite do dia gastam nada e não abrem issue: o log mostra `Pulado em ... : sem créditos` (ou `sem chave`, `limite do dia`). Pedido recusado (`401`, `400`, `404`), duas quedas seguidas do provedor ou chamadas esgotadas sem fechar as dicas contam como falha da fonte e abrem a issue `fonte-quebrada`. O log traz uma linha por chamada, com os motivos das dicas recusadas (`[Casa] chamada 1: 44 de 45 dicas (recusas: resposta na dica 2)`). Para **parar de gastar**, esconda a Casa no painel ou apague o secret `DEEPSEEK_API_KEY`.

Em `/admin` → **Fontes geradas** também se escolhe o tamanho da grade (9 a 15) e a dificuldade, que valem a partir da próxima geração, e se descarta a cruzada de hoje enquanto nenhuma conta nem x1 a usa; a coleta seguinte gera outra.

Depois da coleta, o mesmo workflow roda `auth cleanup` (feature 035), que apaga pendências de cadastro, tokens de recuperação e pedidos de troca de e-mail vencidos e as contagens de tentativas com mais de 2 dias, ver [E-mail](#e-mail-confirmação-do-cadastro-e-recuperação-de-senha). Esse passo roda mesmo se a coleta falhar.

Em repositório público, o GitHub desativa agendamentos depois de 60 dias sem atividade. O job `keepalive` do próprio workflow reativa o agendamento todo dia 1. Para conferir ou reativar à mão:

```sh
gh workflow list --all          # "Coleta de puzzles" deve estar "active"
gh workflow enable collect.yml  # reativa, se estiver desativado
```

## Segredo vazado

Um segredo exposto (colado num commit, numa issue, num log, numa conversa) é considerado comprometido: troque-o. Apagar do histórico não basta.

- **`DATABASE_URL`**: no Neon, **Roles → resetar a senha** do papel; atualize o valor no Render e no secret do GitHub.
- **`PROXY_SECRET`**: gere outro (seção 4); troque primeiro no Render e logo depois no Pages (Production). Entre as duas trocas a API responde `403` por alguns minutos.
- **`CLOUDFLARE_API_TOKEN`**: em **My Profile → API Tokens**, revogue e crie outro com a mesma permissão.
- **`RENDER_DEPLOY_HOOK_URL`**: em **Settings → Deploy Hook**, regenere e atualize o secret.
- **`RELEASE_APP_PRIVATE_KEY`**: na página do GitHub App, gere uma chave nova, atualize o secret e apague a antiga.
- **`DEEPSEEK_API_KEY`**: no painel da DeepSeek, **API keys**, apague a chave e crie outra; atualize o secret do GitHub.

## Limites do plano gratuito

Consultados em 2026-10; confira os painéis se algo parar.

| Provedor                         | Limite                                                                                                                                                                                                         | Ao estourar                                                               |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Render (API)                     | 750 horas de instância por workspace e 5 GB de banda de saída por mês; dorme após 15 min sem uso; acorda em cerca de 1 min. Com o ping, a API fica ligada ~744 h por mês: só cabe um serviço free no workspace | o serviço fica suspenso até o mês virar; o consumo aparece em **Billing** |
| Neon (banco)                     | 0,5 GB de dados e 100 horas de computação por mês; suspende após 5 min sem uso. Por isso o health check do Render e o ping usam `/api/live`, e não `/api/health` (que roda `select 1`)                         | consultas falham até o mês virar; acompanhe em **Usage**                  |
| Cloudflare (Function do repasse) | 100 mil pedidos por dia                                                                                                                                                                                        | `/api/*` falha até o dia virar                                            |
| GitHub Actions                   | ilimitado em repositório público                                                                                                                                                                               | —                                                                         |

Backup: o plano gratuito do Neon guarda um histórico curto para restauração (**Branches → Restore**); confira a janela atual no painel.

## Servidor dormindo

O site espera a API acordar, mostra "Acordando o servidor" depois de 2 s e desiste com "Tentar de novo" aos 90 s. O repasse transforma qualquer página HTML do provedor (a de "acordando" e o desafio, que chega com `429`) e falhas de conexão num `503`, que o site trata como espera; um `429` em texto puro passa como está. Em todos esses casos, e em qualquer 5xx, registra no log da Function (`repasse: ...`) o status e o `content-type` recebidos.

**O repasse não acorda a API (observado em 2026-11-10 e 2026-11-11).** Com a instância free dormindo, o edge do Render (Cloudflare na frente de `*.onrender.com`) só acorda o serviço para um navegador. Pedidos sem navegador (a Function, `curl`, monitores) recebem `429`: em 2026-11-10 em `text/plain`; em 2026-11-11 com `cf-mitigated: challenge` e a página "Just a moment...". O pedido nunca chega à API, e os logs do Render ficam vazios. Com a API acordada, todos esses pedidos recebem `200`. Isso não aparece no changelog do Render; a documentação dele ainda diz que qualquer pedido HTTP acorda o serviço.

**Como a API fica acordada:**

- `GET /api/live` responde `200 { "status": "ok" }` sem tocar o banco e passa sem o segredo do repasse. `/api/health` continua checando o banco para o Deploy e para `/status`.
- O health check do Render usa `/api/live` (`render.yaml` e **`cruzadinha-api` → Settings → Health Check Path**; o arquivo só vale na sincronização do Blueprint, então mude os dois).
- Um monitor do [UptimeRobot](https://uptimerobot.com) (plano free; tipo `HTTP(s)`, alerta por e-mail, sem página de status pública) chama `https://<serviço>.onrender.com/api/live` a cada 5 minutos e avisa por e-mail quando falha. Não use 10 minutos: um ping perdido deixaria a API dormir.

**Se a API dormir mesmo assim** (e-mail de "Down" do UptimeRobot, ou o site preso em "Acordando o servidor"): abra `https://<serviço>.onrender.com/api/health` num navegador e espere o JSON. O ping não consegue acordá-la sozinho.
