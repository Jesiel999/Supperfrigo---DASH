// ─── Auth & Multi-Tenant ──────────────────────────────────────
export interface LoginPayload {
  username:  string;
  password:  string;
  tenant_id?: number;
}
// ─── Sistemas, Modulo & Aplicação ─────────────────────────────
export interface ModuloMenu {
  codigo: string;
  nome: string;
  rota: string | null;
}

export interface AplicacaoMenu {
  nome: string;
  slug: string;
  modulos: ModuloMenu[];
}

export interface SistemaMenu {
  nome: string;
  slug: string;
  aplicacoes: AplicacaoMenu[];
}

export interface MenuResponse {
  sistemas: SistemaMenu[];
}
// ─── Permissão ────────────────────────────────────────────────
export interface Permissao {
  id: number;
  recurso: string;
  label: string;
  categoria: string;
  visualizar: boolean;
  exportar?: boolean;
  criar: boolean;
  editar: boolean;
  excluir: boolean;
}

export type AcaoPermissao =
  | 'visualizar'
  | 'criar'
  | 'editar'
  | 'excluir';

export interface EmpresaAutorizada {
  codigo: number;
  nome:   string;
}
export interface AcessoTenantUsuario {
  id: number;
  nome: string;
  principal: boolean;
  perfil_id: number | null;
  perfis: { id: number; nome: string }[];
}

export interface AlteracaoAcessoTenant {
  tenant_id: number;
  perfil_id: number | null;
}

export interface TenantInfo {
  id:   number;
  nome: string;
  slug: string;
}

export interface PermissaoRecurso {
  recurso: RecursoSistema;
  acoes: Permissao[];
}

export interface TenantPerfil {
  id: number;
  nome: string;
}

export interface Perfil {
  id: number;             
  nome: string;
  descricao: string;
  cor: string;
  total_usuarios: number;
  permissoes: Permissao[];
  ativo?: boolean;
  tenants?: TenantPerfil[];
  editavel?: boolean;
  is_admin?: boolean; 
}

export interface CreatePerfilRequest {
  nome: string;
  descricao: string;
  cor: string;
  permissoes: {
    [recurso: string]: {
      visualizar: boolean;
      criar: boolean;
      editar: boolean;
      excluir: boolean;
    }
  }
}

export interface UpdatePerfilRequest {
  disponibilizar_todos?: boolean;
  nome: string;
  descricao: string;
  cor: string;
  permissoes: {
    [recurso: string]: {
      visualizar: boolean;
      exportar?: boolean;
      criar: boolean;
      editar: boolean;
      excluir: boolean;
    }
  }
}

export interface AuthResponse {
  access_token: string;
  token_type:   string;
  usuario:      Usuario;  
}

export type PermissoesMap = Record<string, string[]>;

export interface PermissoesResponse {
  total: number;
  perfis: Perfil[];
  tenants_administraveis?: TenantPerfil[];
}

export interface Empresas {
  codigo_empresa: number;
  nome_empresa: string;
}

export interface UsuarioEmpresasResponse {
  codigos: number[];
  sem_restricao: boolean;
}

export interface VinculoPlanejamento {
  escopo_id: number;
  pode_editar: boolean;
}

export interface EscopoPlanejamentoUsuario {
  escopo_id: number;
  pai_escopo_id: number | null;
  tipo: 'grupo' | 'empresa' | 'filial' | 'corporativo';
  nome: string;
  pode_editar: boolean | 0 | 1 | null;
}

export type RecursoSistema =
  | 'negociacoes' | 'estoque_notas'
  | 'gp_agenda' | 'gp_reunioes' | 'gp_pdi' | 'gp_dho' | 'gp_recrutamento' | 'gp_transicao'
  | 'gp_folha' | 'gp_folha_individual'
  | 'notas_rpa' | 'pos_venda' | 'oficina'
  | 'inadimplencia'           | 'dre'                     |   'pmp'             |   'pmr'                   |   'colaboradores'
  | 'aging'                   | 'cobrancas'               |   'receber'         |   'frota'                 |   'cadastroEmpresa'
  | 'pagar'                   | 'fluxo_caixa'             |   'usuarios'        |   'equipamentos'          |   'cadastroSimples'
  | 'permissoes'              | 'relatorios'              |   'aging_report'    |   'chips'                 |   'fcp'
  | 'credito'                 | 'estoque_movimentacao' | 'estoque_veiculos'    |   'chamados_geral'  |   'cadastroAuxiliares'    |   'cadastroAvisos'    |   'termo' | 'planejamento_anual' | 'planejamento_gerencial';

// ─── Nav
export interface NavItem    { label: string; icon: string; route: string; badge?: number; permissao?: RecursoSistema; }
export interface NavSection { label: string; items: NavItem[]; }
export interface DashboardTab { label: string; route: string; badge?: number; }

export interface Usuario {
  id: number;
  username: string;
  nome: string;
  email: string;

  tenant_id: number;
  tenant_nome: string;
  tenant_slug: string;

  perfil_id: number;
  perfil_nome: string;
  perfil_cor: string;
  is_admin: boolean;

  ativo: boolean;
  telefone?: string;
  permissoes: PermissoesMap;
  modulos_bi?: string[];
  empresas_bi?: EmpresaAutorizada[];
  empresas: EmpresaAutorizada[];
  tenants: TenantInfo[];
  ultimo_acesso?: string | null;
}

export interface UsuarioAdmin {
  id: number;
  username: string;
  nome: string;
  email: string;
  telefone?: string | null;
  perfil_id: number;
  perfil_nome?: string | null;
  perfil_cor?: string | null;
  is_admin: boolean;
  ativo: boolean;
  criado_em?: string | null;
  ultimo_acesso?: string | null;
  email_acesso_enviado?: boolean | null;
  email_acesso_local?: boolean;
}
 
// UsuariosService / UsuariosResponse devem usar UsuarioAdmin[] em vez de Usuario[]:
export interface UsuariosResponseAdmin {
  total: number;
  usuarios: UsuarioAdmin[];
}
 

export interface CreateUsuarioRequest {
  username: string;
  nome: string;
  email: string;
  telefone: string;
  acessos_tenant?: AlteracaoAcessoTenant[];
  password?: string;
  enviar_acesso?: boolean;
  perfil_id: number;
  escopos_planejamento?: VinculoPlanejamento[];
}

export interface UpdateUsuarioRequest {
  nome: string;
  email: string;
  telefone: string;
  perfil_id: number;
  ativo: boolean;
  escopos_planejamento?: VinculoPlanejamento[];
}

export interface UsuariosResponse {
  total: number;
  usuarios: Usuario[];
}

export interface ResetSenhaRequest {
  usuario_id: number;
  nova_senha: string;
}
