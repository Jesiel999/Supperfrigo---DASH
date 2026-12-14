import { HttpErrorResponse } from '@angular/common/http';

const rotulos: Record<string, string> = {
  username: 'Usuário',
  password: 'Senha',
  email: 'E-mail',
  nova_senha: 'Nova senha',
  nome: 'Nome',
  perfil_id: 'Perfil de permissões',
};

export function mensagemErroApi(erro: unknown, padrao: string): string {
  if (!(erro instanceof HttpErrorResponse)) {
    return erro instanceof Error && erro.message ? erro.message : padrao;
  }

  const detalhe: unknown = erro.error?.detail;
  if (typeof detalhe === 'string' && detalhe.trim() && detalhe !== 'Not Found') return detalhe;

  if (Array.isArray(detalhe)) {
    const mensagens = detalhe.flatMap(item => {
      if (typeof item?.msg !== 'string') return [];
      const campo = Array.isArray(item.loc) ? item.loc.at(-1) : null;
      const rotulo = typeof campo === 'string' ? rotulos[campo] : undefined;
      if (campo === 'token') return ['Link inválido ou expirado. Solicite um novo e-mail.'];
      if (item.type === 'missing' && rotulo) return [`${rotulo} é um campo obrigatório.`];
      if (campo === 'email') return ['Informe um endereço de e-mail válido.'];
      if (item.type === 'string_too_short' && rotulo && typeof item.ctx?.min_length === 'number') {
        return [`${rotulo} deve ter no mínimo ${item.ctx.min_length} caracteres.`];
      }
      if (item.type === 'string_too_long' && rotulo && typeof item.ctx?.max_length === 'number') {
        return [`${rotulo} deve ter no máximo ${item.ctx.max_length} caracteres.`];
      }
      return [rotulo ? `${rotulo} — ${item.msg}` : item.msg];
    });
    if (mensagens.length) return [...new Set(mensagens)].join(' ');
  }

  if (detalhe && typeof detalhe === 'object' && 'message' in detalhe &&
      typeof detalhe.message === 'string' && detalhe.message.trim()) {
    return detalhe.message;
  }

  return padrao;
}
