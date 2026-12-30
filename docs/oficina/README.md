# OFICINA · Gestão de ordens de serviço

Acesse **OFICINA → Gestão da oficina → Dashboard Gerencial** ou `/oficina`. A página começa com os últimos 30 dias, incluindo hoje, no horário de Brasília. A seleção de empresas acompanha o filtro da barra superior do CORUJA. Em **Filtros**, combine situação, cliente, consultor, placa, tipo de OS, atendimento e número. Use **Aplicar** para confirmar. **Limpar** volta ao período inicial, às empresas autorizadas e à visão consolidada.

## Guia de leitura

| Rota em `/oficina/` | Uso |
|---|---|
| `gerencial` | Compare indicadores com os dias anteriores, acompanhe entradas e fechamentos e consulte as definições pelo ícone de informação. |
| `ordens` | O período usa **Fechamento** por padrão. A lista e o CSV mostram as OS fechadas no intervalo, inclusive as que entraram antes. Para localizar OS abertas, selecione **Entrada** ao lado das datas. |
| `operacional` | Localize gargalos por situação e prazo. A lista começa pela previsão vencida mais antiga e termina pelas pendentes sem previsão. |
| `financeiro` | Confira faturamento, ticket e composição. Os gráficos mensais incluem apenas a parte de cada mês dentro do filtro. Em um único mês a evolução é diária. Em um único dia consulte os totais. |
| `consultores` | Ordene por coluna, inclusive faturamento, quantidade fechada, ticket e tempo. Clique para ver as OS relacionadas e use a data de referência para conferir um indicador específico. Compare também volume, complexidade e período. |
| `empresas` | Selecione uma unidade para abrir o painel filtrado por tenant e empresa. Remova a seleção pelo botão com o nome da empresa. As duas tabelas comparativas permitem exportar para Excel. |
| `alertas` | Clique na ocorrência para conferir as ordens que geraram a contagem. Remova o recorte pelo botão com o nome do alerta. |

Em **Análise Financeira**, use **Ver OS fechadas** para conferir os valores com os mesmos filtros. A consulta por consultor e o botão **Limpar** também usam fechamento como referência inicial. Para consultar as OS recebidas ou os orçamentos, selecione **Entrada**. O acompanhamento de pendências continua por entrada e cada alerta usa a data do seu evento.

**Apenas OS efetivamente fechadas entram no faturamento gerencial.** Os valores vêm da capa da ordem e podem divergir da emissão fiscal ou dos recebimentos.

## Fonte e arquitetura

O ETL existente atualiza a Silver com chave única `(tenant_id, codigo_empresa, codigo_os)`. A API usa `vw_bi_ordem_servico`, o detalhe de `services.ordens_servico`, a relação `slv_ordem_servico_veiculo` e os cadastros `slv_empresa` e `slv_veiculo`. A busca por placa principal ou adicional usa `EXISTS`, preservando uma linha por ordem. O veículo é localizado por tenant e código Sances. O modelo pode faltar no cadastro.

O módulo consulta apenas o banco do CORUJA. A atualização depende da [integração de OS já existente](../../../ETL/docs/ordens_servico_sances.md). A extração padrão consulta documentos do tipo OS. O indicador de orçamento abrange somente registros identificados como orçamento que chegaram à base. Zero nesse indicador não comprova ausência de orçamentos avulsos no ERP.

A API FastAPI utiliza `connection_mysql`, `get_current_user`, `filtro_de_empresas` e os schemas das ordens. A camada `API/services/oficina.py` centraliza predicados, fórmulas e limites de alerta. O banco filtra, soma e agrupa. O serviço combina os subtotais antes de calcular médias e percentuais, inclusive nas análises por empresa e consultor. Os códigos dos grupos são separados por tenant. As telas só formatam, ordenam grupos já agregados e apresentam resultados.

O Angular usa carregamento sob demanda, `ShellComponent`, `MenuStateService`, `EmpresaFilterService`, `ApiService`, `KpiCardComponent`, `LineChartComponent`, `IconComponent` e `ExcelExportService`. As sete áreas reutilizam um componente com filtros compartilhados, temas claro, escuro e sistema e cancelamento de consultas substituídas.

## Regras dos indicadores

As datas são locais em `America/Sao_Paulo`. O intervalo inclui o primeiro e o último dia, usando um limite exclusivo no início do dia seguinte. A API aceita até 732 dias por consulta. O período anterior tem o mesmo número de dias corridos e termina na véspera do início escolhido. A variação é `100 × (atual − anterior) / |anterior|`. Sem denominador ou com denominador zero, a interface mostra um traço ou “Sem base”. As variações de percentuais também são relativas.

A base guarda o estado atual e as últimas datas de cada ordem. Para entender o painel, separe **eventos no período** de **situação atual das ordens que entraram no período**. Uma OS recebida em novembro e fechada em dezembro entra no volume de novembro e no faturamento de dezembro. Filtros de situação usam o estado atual. Os números de períodos passados podem mudar após uma reabertura ou correção.

| Indicador | Base e regra |
|---|---|
| Recebidas | Entrada no período com `orcamento = 0`. Registros sem classificação são sinalizados e ficam fora dos indicadores de OS. |
| Abertas, aguardando e reservadas | Situações 1, 4 e 5 das recebidas. A distribuição também mostra fechadas válidas, canceladas e outras. Cada participação divide a quantidade pela soma das recebidas. |
| Pendentes, liberação e andamento | Pendentes são recebidas nas situações 1, 4 ou 5. Liberação inclui situação 4 ou a marca ativa entre as pendentes. As demais pendentes estão em andamento. A marca de liberação pode existir em uma OS aberta. |
| Orçamentos em aberto | Entrada no período, `orcamento = 1`, situação 1, 4 ou 5. |
| Fechadas | Situação 3 com fechamento no período, sem cancelamento igual ou posterior e sem reabertura posterior ao fechamento. A ordem fechada novamente conta uma única vez pelo fechamento mais recente. |
| Canceladas e reabertas | Canceladas exigem situação 2 com cancelamento no período. Reabertas têm a última reabertura no período. |
| Taxas de cancelamento e reabertura | Entre as recebidas, percentual atualmente cancelado e percentual com registro de reabertura. Ambos usam as recebidas como denominador. |
| Faturamento, peças, serviços e descontos | Somas separadas de `total_geral`, `total_pecas`, `total_servicos` e `total_desconto` das fechadas. O desconto não é abatido novamente. Nulos não acrescentam valor. Fechamentos sem total são sinalizados. |
| Ticket e participação | Faturamento dividido pela quantidade fechada, inclusive fechamentos sem total. Participação é a soma de peças ou de serviços dividida pelo faturamento, multiplicada por 100. |
| Atendimento e permanência | Médias em horas de fechamento menos entrada entre as fechadas e de saída menos entrada entre as recebidas, respectivamente. Excluem pares incompletos ou invertidos. |
| Entregas no prazo | 100 × fechadas até a previsão / fechadas com previsão válida. A previsão deve existir. Havendo entrada, previsão e fechamento devem ser iguais ou posteriores à entrada. |
| Atrasadas e atraso médio | Pendentes cuja previsão passou no momento da consulta. O percentual usa todas as pendentes como base. O atraso médio usa só as vencidas e mede horas desde a previsão. |

Os alertas e a central compartilham as condições SQL. Os limites ficam em `LIMITES` no serviço. Entregas de agora até **24 h** são próximas, as posteriores estão dentro do prazo e as sem previsão formam um grupo próprio. OS antigas têm pelo menos **7 dias** de pendência desde a entrada. O alerta de desconto começa em **20%** da soma de peças e serviços, desde que a soma seja positiva e ambos os valores existam. A alta de pendências exige pelo menos **25%** sobre uma base anterior positiva. Essa comparação usa as entradas de cada período ainda pendentes hoje. Para localizar ordens antigas, amplie a data inicial. A base disponível não reconstrói o estoque pendente em uma data passada.

## Contrato da API

As três rotas GET ficam em `/pos_venda/oficina` e exigem a autenticação padrão do CORUJA. A seleção enviada pelo navegador sempre se restringe ao escopo efetivo do usuário.

| Rota | Resposta |
|---|---|
| `/gerencial` | `atual`, `anterior`, `variacao`, datas, relógio da consulta, limites, alertas, evolução diária até 92 dias ou mensal acima disso e totais por mês. Use `incluir_grupos=false` quando dispensar os rankings. |
| `/ordens` | `data`, `total`, `pagina`, `limite`, `paginas` e `referencia`. Use `csv=true` para exportar o conjunto filtrado na mesma ordem, sem limite de página. |
| `/ordens/{tenant_id}/{id_empresa}/{codigo_os}` | Identificação, cliente, veículo e adicionais, atendimento, financeiro e controle. O número impresso da OS pode se repetir entre empresas. Use a chave do resultado da lista. |

Os filtros comuns incluem `inicio` e `fim` em AAAA-MM-DD, `id_empresa` repetível, `sem_empresas=true` para seleção vazia, `tenant_id`, `empresa`, `situacao` de 1 a 5, `consultor` por código, `sem_consultor`, `nome_consultor` e `cliente` por parte do nome ou código, `placa` completa, `tipo_os`, `numero_os` e `atendimento=os|orcamento`.

Na central, `referencia` aceita `fechamento` (padrão), `entrada`, `cancelamento`, `reabertura`, `alteracao` e `movimento`. Movimento reúne por ordem única os quatro primeiros eventos. Alteração usa apenas `data_hora_alteracao`. O filtro `alerta` seleciona a data correspondente à regra. As opções são `atrasadas`, `liberacao`, `antigas`, `sem_previsao`, `desconto_alto`, `reabertas`, `canceladas`, `pendentes`, `proximas` e `no_prazo`.

`pagina` começa em 1. `limite` aceita 1 a 200 e o padrão é 25. Use `ordenar_por` com uma coluna permitida em `ORDENACAO` e `direcao=asc|desc`. A opção especial `prioridade` ordena pela previsão crescente, com nulos ao final. O desempate usa a chave da OS.

### Consultas de exemplo

```http
GET /pos_venda/oficina/gerencial?inicio=2026-12-01&fim=2026-12-31&id_empresa=4&id_empresa=5
GET /pos_venda/oficina/ordens?inicio=2026-12-01&fim=2026-12-31&alerta=atrasadas&ordenar_por=prioridade&pagina=1&limite=25
GET /pos_venda/oficina/ordens?referencia=fechamento&consultor=7&atendimento=os&csv=true
GET /pos_venda/oficina/ordens?referencia=alteracao&placa=ABC1D23
GET /pos_venda/oficina/ordens/1/4/123
```

Sem sessão a API responde 401. Ausência de acesso ao módulo retorna 403. Uma chave inexistente ou fora das empresas autorizadas retorna 404. Filtros inválidos retornam 422. A lista e a exportação excluem o documento do cliente. No detalhe, apenas o administrador do tenant da ordem pode ver até os quatro caracteres finais de um documento com pelo menos oito caracteres. Tokens técnicos precisam do escopo `oficina`, ficam limitados ao seu tenant e não recebem o documento.

## Instalação e verificação

1. No banco do CORUJA, confirme a migração de OS `BD/database/migrations/20261223_sances_ordens_servico.sql`. Em seguida, execute `BD/database/migrations/20261223_oficina_gerencial.sql` com a conta de migração. O bootstrap local já segue essa ordem para instalações novas e existentes.
2. A migração registra sistema, aplicação, módulo e permissão e acrescenta seis índices à Silver. Eles começam por tenant e cobrem fechamento, cancelamento, reabertura, número da ordem, consultor com entrada e empresa com entrada. A criação pode demandar tempo em bases grandes. Não há novas tabelas, cópias de OS ou agendamento próprio.
3. Publique a API com o processo habitual de `app:app` e o Angular compilado com `npm run build` em `DASH`. Preserve o encaminhamento existente de `/pos_venda` para a API e a navegação Angular em `/oficina`.
4. Libere **visualizar** no módulo `oficina` para os perfis escolhidos e renove a sessão. A migração preserva as concessões atuais. Administradores seguem a regra de acesso do tenant.
5. Confira o último sucesso do job `ordens_servico_sances` em `pipeline_execucao`, o período importado e as empresas permitidas. O horário no painel indica o cálculo. A última alteração na OS se refere ao dado de origem. O [guia do ETL](../../../ETL/docs/ordens_servico_sances.md) descreve monitoramento, execução e recuperação.
6. Para homologar valores, selecione uma empresa e um período completo. Exporte as ordens por fechamento e reconcilie a quantidade e a soma de `total_geral` com o painel e com o ERP. Confira separadamente cancelamentos, reaberturas e registros sem total.

O painel executa uma agregação por tipo de evento e, sob demanda, mais três consultas de agrupamento e uma de nomes de empresa. A lista faz contagem e busca paginada. A API transmite CSV em lotes de 500 linhas, com proteção contra fórmulas e separador ponto e vírgula. O navegador recebe o arquivo como Blob. Não há cache compartilhado de indicadores. O resultado reflete o escopo efetivo, a posição da Silver e o relógio dos prazos em cada consulta.

## Testes e evidências

Execute com as dependências do projeto e as variáveis locais já configuradas. Os testes integrados exigem a conta de desenvolvimento com permissão para criar e remover o próprio schema temporário em `127.0.0.1:3309/coruja_bi_local`.

```powershell
Push-Location API
python -m unittest discover -s tests -v
python scripts/test_oficina_mariadb.py
Pop-Location
python BD/scripts/test_ordens_servico.py
Push-Location DASH
npm run build
Pop-Location
```

Na validação de 23/12/2026, os seis testes unitários e de rotas de Oficina e os seis de integração com MariaDB passaram. A suíte isolada da API executou 17 com sucesso e reservou dois para a suíte integrada de OS. Os nove testes integrados de OS e os seis de API que eles acionam passaram, incluindo os dois reservados. A compilação Angular de produção passou. A migração foi aplicada duas vezes no banco local e o menu foi conferido com e sem autorização.

Com 50 mil OS sintéticas, 50 consultores e um mês de consulta, o painel com rankings retornou em **0,533 s** com 19.727 bytes e a primeira página de 25 OS em **0,140 s** com 19.052 bytes. A medição usa FastAPI TestClient e MariaDB local em uma execução, sem concorrência. Não é uma garantia de latência em produção.

As capturas abaixo usam o build de produção em um servidor local descartável, com sessão de teste e dados fictícios. O navegador confirmou paginação, troca de empresa, manutenção do filtro, navegação por alerta, consultor e empresa, pesquisa, detalhe, limpeza, estado vazio e visualização a 390 px. Na captura, 98 ordens foram fechadas no período e 97 das 145 entradas estão fechadas. A diferença ilustra as duas datas de referência. A instalação local estava sem OS reais para a conciliação com o Sances.

[Dashboard no tema escuro](oficina-gerencial.png) · [Financeiro no tema claro](oficina-financeiro.png) · [Pesquisa por número](oficina-busca.png) · [Detalhe com documento protegido](oficina-detalhe.png)

## Arquivos

| Projeto | Criados | Alterados |
|---|---|---|
| BD | `database/migrations/20261223_oficina_gerencial.sql` | `scripts/bootstrap_coruja_local.py` |
| API | `routers/oficina_router.py`, `services/oficina.py`, `tests/test_oficina.py`, `scripts/test_oficina_mariadb.py` | `app.py`, `auth/escopo_bi.py` |
| DASH, sob `src/app` | `pages/oficina/oficina.ts`, `oficina.html`, `oficina.scss`, `indicadores.ts` na mesma pasta e `shared/models/oficina.models.ts` | `app.routes.ts`, `shared/models/admin/usuario.models.ts`, `shared/services/admin/home.service.ts`, `shared/services/api.service.ts`, `shared/services/menu-state.service.ts` |
| DASH, sob `docs/oficina` | Este guia e quatro capturas PNG | — |
