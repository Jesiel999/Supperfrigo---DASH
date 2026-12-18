const proxy = require('./proxy.conf.json');

if (process.env.CORUJA_DASH_API_TARGET) {
  for (const route of Object.values(proxy)) route.target = process.env.CORUJA_DASH_API_TARGET;
}

// Estas rotas compartilham o prefixo com endpoints da API.
for (const prefix of ['/home', '/financeiro', '/estoque', '/telemetria', '/planejamento']) {
  proxy[prefix] = {
    ...proxy[prefix],
    bypass(request) {
      const isPageRequest = ['GET', 'HEAD'].includes(request.method)
        && request.headers.accept?.includes('text/html');
      const path = request.url?.split('?')[0];
      const isPlanningPage = /^\/planejamento(?:-gerencial|-custos)?\/?$/.test(path ?? '');
      return isPageRequest && (prefix !== '/planejamento' || isPlanningPage) ? '/index.html' : undefined;
    },
  };
}

module.exports = proxy;
