const proxy = require('./proxy.conf.json');

// Estas rotas compartilham o prefixo com endpoints da API.
for (const prefix of ['/home', '/financeiro', '/estoque', '/telemetria']) {
  proxy[prefix] = {
    ...proxy[prefix],
    bypass(request) {
      const isPageRequest = ['GET', 'HEAD'].includes(request.method)
        && request.headers.accept?.includes('text/html');
      return isPageRequest ? '/index.html' : undefined;
    },
  };
}

module.exports = proxy;
