# Diagnóstico — resumo do estoque de veículos

Data: 2026-12-03

## Sintoma relatado

A tabela de estoque atual de veículos aparece, mas indicadores e gráficos do resumo não.

## Diagnóstico pelo código

- O frontend consulta separadamente `/estoque_veiculos/atual` e `/estoque_veiculos/resumo`.
- Antes da correção, ambas estavam em um `forkJoin`: se o resumo falhasse, nenhum resultado era aplicado, mesmo quando a listagem funcionava.
- O resumo da API executa consultas sobre a view Gold `vw_bi_estoque_veiculos` para totais, agrupamentos e permanência. Falha na view/schema ou imagem publicada pode afetar o resumo independentemente da listagem.
- O log de browser informado antes mostrou 404 da rota na porta 8000. O código local contém a rota. Um 404 requer publicar a API que contém essa rota; mudanças somente no Angular não corrigem rota ausente no servidor.
- A causa exata do resumo ainda depende do status atual retornado pela chamada de rede (404, 403, 422 ou 503) e do log da API correspondente. O anexo disponível contém log do ETL, não o traceback da requisição da API.

## Correção local

- Requisições de listagem e resumo agora são independentes. Se uma falhar, o resultado da outra continua visível.
- Indicadores mostram carregamento próprio e mensagem específica de falha do resumo; console registra separadamente o erro HTTP do resumo.
- A listagem continua carregando como antes e erros dela permanecem separados.

## Validação

- `npm run build` no DASH: aprovado em 2026-12-03.
- Não foi executada chamada à API de produção e o servidor não foi alterado.

## Próximo diagnóstico em produção

Após publicar o frontend, inspecionar no DevTools > Network a resposta de `/estoque_veiculos/resumo` e o log do `bi-api` no mesmo horário. Status 404 indica imagem/roteamento desatualizado; 403 indica autorização/tenant; 422 indica contrato de query; 503 indica falha SQL, frequentemente dependência da view Gold. Registrar status e corpo de resposta antes de classificar como corrigido.
