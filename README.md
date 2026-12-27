# CORUJA — Frontend

Frontend do CORUJA para BI, finanças, estoque, telemetria, chamados, planejamento estratégico, gestão de pessoas e administração.

O frontend principal está em `DASH/`: Angular standalone com carregamento lazy das páginas. Existe também um frontend independente em `PLANEJAMENTO/DASH/`, usado pelo módulo de planejamento quando executado isoladamente.

## Sumário

- [Visão geral](#visão-geral)
- [Tecnologias](#tecnologias)
- [Executar localmente](#executar-localmente)
- [Configuração da API](#configuração-da-api)
- [Arquitetura](#arquitetura)
- [Módulos e rotas](#módulos-e-rotas)
- [Autenticação e autorização](#autenticação-e-autorização)
- [Comunicação com a API](#comunicação-com-a-api)
- [Componentes compartilhados](#componentes-compartilhados)
- [PWA e tema](#pwa-e-tema)
- [Build e publicação](#build-e-publicação)
- [Convenções e solução de problemas](#convenções-e-solução-de-problemas)

## Visão geral

O `DASH` entrega uma interface corporativa autenticada e multi-tenant. Após o login, a Home mostra os módulos permitidos; cada área usa páginas, services e contratos TypeScript próprios.

```text
Login → JWT → AuthService/guards → Shell (sidebar/topbar)
     → página lazy → service HTTP → API CORUJA → dados do tenant
```

## Tecnologias

- Angular 21, TypeScript 5.9, RxJS 7.8 e componentes standalone.
- Angular Signals/Computed Signals e Angular CDK.
- AG Grid para tabelas e XLSX para exportação Excel.
- SCSS/CSS responsivo, tema claro/escuro e manifest PWA.

## Executar localmente

Requisitos: Node.js compatível com Angular 21 e npm.

```bash
cd DASH
npm install
npm start
```

A aplicação fica em `http://localhost:4200`. Comandos disponíveis:

```bash
npm start       # desenvolvimento
npm run build   # build
npm run watch   # build incremental
```

## Configuração da API

Os ambientes ficam em `src/environments/`. `apiUrl` está vazio, então o frontend usa URLs relativas. O proxy em `proxy.conf.cjs`/`proxy.conf.json` encaminha as chamadas ao backend.

Para usar uma API local em outro endereço:

```powershell
$env:CORUJA_DASH_API_TARGET = "http://127.0.0.1:8000"
npm start
```

O proxy também contém o bypass de navegação para `index.html`; respostas JSON da API não devem receber fallback SPA.

## Arquitetura

```text
DASH/
├── public/                  # manifest e arquivos públicos
├── src/
│   ├── environments/        # configuração por ambiente
│   ├── assets/              # ícones e recursos estáticos
│   └── app/
│       ├── auth/            # login, sessão, guards e interceptor JWT
│       ├── layout/          # shell, sidebar e topbar
│       ├── pages/           # telas por domínio
│       └── shared/
│           ├── components/  # tabelas, gráficos, filtros e cards
│           ├── config/      # tema e cores
│           ├── formaters/   # formatação de valores
│           ├── models/      # contratos TypeScript da API
│           └── services/    # acesso à API e estado compartilhado
```

As páginas usam `loadComponent` e são carregadas sob demanda. `ShellComponent` fornece a estrutura comum das áreas internas; `Shell-sfiltro` é usado nas áreas com filtro global específico.

## Módulos e rotas

| Módulo | Rotas principais | Responsabilidade |
|---|---|---|
| Acesso | `/` | Login e sessão |
| Home | `/home` | Avisos, atalhos e visão inicial |
| Telemetria | `/telemetria/frota` | Acompanhamento da frota |
| Planejamento | `/planejamento`, `/planejamento-custos`, `/planejamento-gerencial` | Planos, metas, KPIs, ações, custos e visão gerencial |
| Financeiro | `/financeiro/inadimplencia`, `/cobrancas`, `/dre`, `/fcp`, `/pmp`, `/pmr`, `/credito`, `/fluxo_caixa`, `/aging_report`, `/receber`, `/pagar` | Indicadores e operações financeiras |
| Estoque | `/estoque/pecas`, `/estoque/veiculos` | Estoque de peças e veículos |
| Chamados | `/chamados/geral` | Solicitações e acompanhamento |
| Gestão de pessoas | `/gestao-pessoas/agenda`, `/reunioes`, `/pdi`, `/dho`, `/recrutamento`, `/transicao` | Agenda, reuniões e desenvolvimento |
| Administração | `/admin/usuarios`, `/permissoes`, `/notas-rpa`, `/equipamentos`, `/chips`, `/cadastroAuxiliares`, `/colaboradores`, `/cadastroEmpresa`, `/cadastroAvisos`, `/termo` | Cadastros, permissões, ativos e termos |

As rotas de negócio usam `authGuard`; as controladas por módulo usam também `permissaoGuard(...)`. O `**` redireciona para `/home`.

### Frontend standalone de Planejamento

`PLANEJAMENTO/DASH` tem entrypoint próprio, `public/config.js` e API base configurável. Implementa escopos, planos, objetivos, KPIs, metas trimestrais, ações, tarefas, retrospectivas, SWOT, histórico e capa do plano.

```bash
cd PLANEJAMENTO/DASH
npm install
npm start
```

O módulo dentro do `DASH` é a integração principal do portal; o standalone é útil para desenvolvimento ou implantação isolada.

## Autenticação e autorização

`AuthService` envia login para `/auth/login`, valida o token em `/auth/me`, persiste sessão, permite troca de tenant em `/auth/trocar-tenant` e expira automaticamente JWT vencido. O interceptor anexa `Authorization: Bearer <token>`.

Chaves usadas no `localStorage`: `ff_token`, `ff_usuario`, `ff_tenant_id`, `ff_empresas_selecionadas` e `ff_empresas_selecionadas_global`. Não versionar tokens, senhas ou dados reais.

`permissaoGuard` consulta as permissões do usuário. O menu da Home é formado pelos metadados `data.menu` em `auth/menu-rota.ts` e nas rotas.

## Comunicação com a API

`ApiService` concentra chamadas transversais; services por domínio concentram chamadas específicas; os contratos ficam em `shared/models`.

- `auth/services/auth.service.ts`: login, JWT, tenant e permissões.
- `shared/services/api.service.ts`: usuários, permissões, financeiro, estoque, avisos e termos.
- `empresas.service.ts`/`empresa-filter.service.ts`: empresas e filtro global.
- `pessoa-filter.service.ts`: filtro de pessoas.
- `excel-export.service.ts`: exportação XLSX.
- `menu.service.ts`/`menu-state.service.ts`: menu e navegação.
- `financeiro/*`, `estoque/*` e `admin/*`: services dos respectivos domínios.

Novas telas devem consumir services, atualizar o model TypeScript correspondente e tratar estados de carregamento, vazio e erro.

## Componentes compartilhados

- `data-table` e `tables`: tabelas, colunas e formatação.
- `kpi-card`: indicadores resumidos.
- `line-chart`, `line-bar`, `donut-chart`: gráficos.
- `pessoa-filter` e `multi-select-filter`: filtros.
- `theme-toggle` permite escolher Claro, Sistema ou Escuro no login e no cabeçalho.
- `icon` renderiza ícones de traço com a cor do elemento pai. Botões que contêm apenas um ícone precisam de um nome acessível.
- `dashboard-help` exibe a descrição e os indicadores de cada painel em uma janela de ajuda com navegação por teclado.

Reutilize `shared/formaters/value-formaters.ts` e os formatadores de tabela para datas, moeda, percentuais e valores.

## PWA e tema

O `ThemeService` lê a preferência `app-tema` no navegador e aplica `data-theme` no elemento HTML. No modo Sistema, acompanha as alterações de tema do dispositivo. As cores, fontes, alturas e medidas globais ficam em [styles.scss](src/styles.scss). Gráficos SVG e células do AG Grid aceitam referências CSS como `var(--info)` e `var(--pos)` e acompanham a alternância sem reconstruir os dados.

Os painéis com a classe `dashboard-bi` compartilham [a grade, os filtros e os cartões](src/app/shared/_dashboard.scss). O shell já aplica a margem interna `--page-gutter`. Use `--panel-gap` entre os blocos. Abaixo de 901 px, o menu lateral abre sobre o conteúdo.

Para verificar uma tela, alterne os temas, teste a navegação com Tab e Escape e confira uma largura de 320 px com valores monetários longos. Nas tabelas largas, a rolagem horizontal deve ficar na própria tabela. Nos gráficos de linha, as setas consultam os pontos e as teclas Home e End vão ao primeiro e ao último valor.

O manifesto e os ícones da PWA ficam em `public/`. Para testar a instalação, sirva o build por HTTPS ou localhost e confira manifesto, ícones e atualização do cache.

### Títulos

A [escala tipográfica](src/app/shared/_typography.scss) usa a família `--font-heading` e os tokens `--heading-*` de [styles.scss](src/styles.scss). Escolha o nível de título pela estrutura do conteúdo. Mantenha os espaçamentos de cada tela no componente.

| Uso | Marcação | Token |
| --- | --- | --- |
| Página | Um `h1` por tela. Um `span` direto recebe a cor de destaque do tema. | `--heading-page` |
| Janela ou painel lateral | `h2` em `.modal-header` ou `.help-header`, `h2.modal-title` ou `h2.drawer-title` | `--heading-dialog` |
| Seção | `h2` | `--heading-section` |
| Cartão ou subseção | `h2.card-title` ou `h3` | `--heading-card` |
| Item | `h4`, `.help-card h3` ou `.heading-item` para o nome de um atalho | `--heading-item` |
| Níveis menores | `h5`, `h6` ou `h3.drawer-sub` | `--heading-compact` |

## Build e publicação

```bash
cd DASH
npm ci
npm run build
```

O conteúdo de `dist/Coruja/browser/` deve ser publicado em `/usr/share/nginx/html/`. O [modelo do Nginx](deploy/coruja.podman.nginx.conf) corresponde a `/etc/nginx/conf.d/default.conf`, incluído **dentro de `http`** pelo arquivo principal da imagem oficial. Se o arquivo no host se chama `nginx.conf`, confira o destino da montagem antes de atualizar. O modelo contém `map`, `upstream` e `server` e pressupõe o arquivo principal da imagem.

### Publicação no Podman

O contêiner `bi_frontend` precisa alcançar `bi-api:8000` na rede Podman. O modelo conserva o DNS de referência `10.89.0.1`. O [instalador](deploy/aplicar-nginx-podman.sh) lê o DNS IPv4 do contêiner. Use Nginx OSS 1.27.3 ou posterior para a [resolução dinâmica do upstream](https://nginx.org/en/docs/http/ngx_http_upstream_module.html#resolve). Mantenha os certificados do domínio em `/etc/letsencrypt/live/coruja.supperfrigo.com.br/` e o webroot do Certbot em `/var/www/certbot`.

No host Linux, a partir da pasta do frontend, confira as montagens e gere uma prévia sem recarregar o serviço.

```bash
podman exec bi_frontend nginx -v
podman inspect bi_frontend --format '{{range .Mounts}}{{println .Source "->" .Destination}}{{end}}'
bash deploy/aplicar-nginx-podman.sh --gerar
```

Se um arquivo do host estiver montado diretamente em `/etc/nginx/conf.d/default.conf`, informe o caminho de origem mostrado pelo comando anterior. O script compara o arquivo com o do contêiner antes da gravação. O exemplo pressupõe que a origem seja `$PWD/nginx.conf`.

```bash
CORUJA_NGINX_ARQUIVO="$PWD/nginx.conf" bash deploy/aplicar-nginx-podman.sh
```

Quando o arquivo estiver apenas na camada gravável do contêiner, use `bash deploy/aplicar-nginx-podman.sh`. Nesse caso, guarde a versão gerada na imagem ou em uma montagem persistente antes de recriar o frontend. O script aceita `CORUJA_NGINX_CONTAINER` e `CORUJA_HTTPS_PORT` para outros nomes e portas. A verificação HTTPS usa a porta publicada em `127.0.0.1`, o nome do domínio e a validação normal do certificado.

O instalador cria um backup no diretório atual, executa `nginx -t`, recarrega o Nginx e verifica páginas HTML e endpoints sem sessão. Se uma etapa falhar após iniciar a gravação, ele tenta restaurar e recarregar a cópia anterior. Publique a API com as rotas de Oficina antes do teste. Uma API antiga que responda 404 fará a validação falhar.

### Conferência do roteamento

| Requisição | Resposta esperada |
|---|---|
| HTTP em `/.well-known/acme-challenge/` | Arquivo de verificação do Certbot ou 404 se ausente |
| Demais caminhos HTTP | 308 para HTTPS, com caminho e parâmetros preservados |
| `/oficina/ordens`, `/financeiro/faturamento`, `/planejamento` | HTML do Angular |
| `/pos_venda/oficina/gerencial`, `/pos_venda/oficina/ordens`, `/pos_venda/gerencial` | JSON da API, 401 sem sessão |
| `/financeiro/dre` e `/telemetria/frota` | Página para GET ou HEAD com `Accept: text/html`, API para solicitações JSON |
| Arquivos JS, CSS e imagens ausentes | 404 sem carregar a aplicação |

O proxy preserva `Authorization`, parâmetros e erros da API. Os anexos de Planejamento e de Termos mantêm os limites do backend de 25 e 10 MiB, com 1 MiB adicional no proxy para multipart. A página inicial e o manifesto exigem revalidação. Os bundles identificados por hash permitem cache longo. Respostas da API usam `no-store`.

Após publicar, valide login, tenant, permissões, exportação e navegação direta. Para investigação, use `podman logs --since 10m bi_frontend`. O log de acesso omite a query string. O campo `status_api` mostra o retorno do upstream. Um 502 pede conferência da rede, do DNS e da disponibilidade do `bi-api`. Um 404 em JSON pede conferência da rota e da versão publicada da API.

## Convenções e solução de problemas

- Prefira standalone, lazy loading e componentes compartilhados.
- Mantenha autorização em guards/services; a interface não é barreira de segurança.
- Não duplique base URLs nem edite `dist/`, `.angular/` ou `node_modules/`.
- Se houver 404, confira backend, `CORUJA_DASH_API_TARGET` e `proxy.conf.json`.
- Se voltar ao login, verifique `ff_token`, `ff_usuario`, validade do JWT e `/auth/me`.
- Se o menu não aparecer, confirme `data: menu(...)` e a permissão retornada.
- Se alterações não aparecerem, limpe `.angular/cache` e o cache da PWA.
- Em erro de dependências, use Node compatível e reinstale com `npm ci`.
