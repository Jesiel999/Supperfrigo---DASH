import type { PosVendaGerencial, PosVendaGerencialFiltros } from '../models/financeiro/pos-venda.models';
import type { OrdemOficina, PaginaOficina, PainelOficina, ParametrosOficina } from '../models/oficina.models';
import type { Negociacao, PainelComercial, PaginaComercial, ParametrosComerciais } from '../models/comercial.models';
import type { FiltroFiscal } from '../models/estoque/movimentacoes';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { map } from 'rxjs/operators';
import {
  ApiResponse,
  InadimplenciaApiItem,
  PmpApiItem,
  PmrApiItem,
} from '../models/financeiro/financeiro.models';
import { EnvioCobrancaPayload, RespostaEnvio } from '../models/financeiro/cobranca.models';
import { TaxaApiItem } from '../models/financeiro/taxa.models';
import { FluxoCaixaItem, FluxoCaixaTitulo } from '../models/financeiro/fluxo_caixa.models';
import {
  Usuario,
  Perfil,
  Permissao,
  PermissoesResponse,
  CreatePerfilRequest,
  UpdatePerfilRequest,
  CreateUsuarioRequest,
  UpdateUsuarioRequest,
} from '../models/admin/usuario.models'
import {
  EstoqueApiItem,
  EstoqueFiltros,
  EstoqueOpcoes,
  EstoquePaginaResponse,
  EstoqueResumoResponse,
  EstoqueVeiculoFiltros,
  EstoqueVeiculosPagina,
  EstoqueVeiculosOpcoes,
  EstoqueVeiculosResumo,
} from '../models/estoque/estoque.models';
import {
  EquipamentoApiItem,
  EquipamentoListaResponse,
  EquipamentoPayload,
  MovimentacaoItem,
  ResumoEquipamentos,
  DropdownItem,
} from '../models/admin/equipamentos.models';
import {
  ChipApiItem,
  ChipPayload,
  EmpresaApiItem,
  EmpresaCreatePayload,
  EmpresaUpdatePayload,
  PessoaApiItem,
  EmpresaListaResponse,
  PessoaPayload,
  PessoaListaResponse,
} from '../models/admin/cadastros.models';
import { DreItem, DreTitulo, DreDespesaMes } from '../models/financeiro/dre.models';
import { FcpItem, FcpTitulo, FcpTituloTable } from '../models/financeiro/fcp.models';
import { FiltroOpcao } from '../components/pessoa-filter/pessoa-filter';
import { AvisoAdmin, StatusIntegracao, Aviso } from '../models/admin/home.models'
import {
  TermoModelo, EmpresaTermo, EmpresaTermoDados, GerarTermoPayload,
  TermoEmitido, CamposTermoResponse,
} from '../models/admin/termo.models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;
  private readonly fiscal = this.base + '/estoque/movimentacoes/';
  private opcoesFiscais({chave, participante, ...params}: FiltroFiscal) {
    const headers: Record<string, string> = {};
    if(chave) headers['X-Chave-Nota'] = String(chave);
    if(participante) headers['X-Participante'] = encodeURIComponent(String(participante));
    return {params, headers};
  }
  movimentacoes<T>(rota: string, filtros: FiltroFiscal) {
    return this.http.get<T>(this.fiscal + rota, this.opcoesFiscais(filtros));
  }
  exportarNotas(filtros: FiltroFiscal) {
    return this.http.get(this.fiscal + 'notas', {...this.opcoesFiscais({...filtros, csv:true}), responseType:'blob'});
  }
  private readonly negociacoes = this.base + '/api/sances/negociacoes';
  getPainelComercial(params: ParametrosComerciais) {
    return this.http.get<PainelComercial>(this.negociacoes + '/gerencial', {params});
  }
  getNegociacoes(params: ParametrosComerciais, veiculos = false) {
    return this.http.get<PaginaComercial>(this.negociacoes + (veiculos ? '/veiculos' : ''), {params});
  }
  getNegociacao({codigo_negociacao, codigo_empresa, tenant_id}: Negociacao) {
    return this.http.get<Negociacao>(this.negociacoes + '/' + codigo_negociacao, {params:{codigo_empresa,tenant_id}});
  }
  exportarNegociacoes(params: ParametrosComerciais) {
    return this.http.get(this.negociacoes, {params:{...params,csv:true}, responseType:'blob'});
  }
  private readonly oficina = this.base + '/pos_venda/oficina';
  getPainelOficina(params: ParametrosOficina) {
    return this.http.get<PainelOficina>(this.oficina + '/gerencial', { params });
  }
  getOrdensOficina(params: ParametrosOficina) {
    return this.http.get<PaginaOficina>(this.oficina + '/ordens', { params });
  }
  getCsvOficina(params: ParametrosOficina) {
    return this.http.get(this.oficina + '/ordens', { params: { ...params, csv: true }, responseType: 'blob' });
  }
  getOrdemOficina(os: OrdemOficina) {
    return this.http.get<OrdemOficina>([this.oficina, 'ordens', os.tenant_id, os.id_empresa, os.codigo_os].join('/'));
  }
  getPosVenda() { return this.http.get<{total:number;data:any[]}>(`${this.base}/pos_venda/atual`); }
  getPosVendaGerencial(filtros: PosVendaGerencialFiltros) {
    let params = new HttpParams().set('inicio', filtros.inicio).set('fim', filtros.fim);
    for (const id of filtros.id_empresa ?? []) params = params.append('id_empresa', id);
    if (filtros.sem_empresas) params = params.set('sem_empresas', 'true');
    if (filtros.granularidade) params = params.set('granularidade', filtros.granularidade);
    return this.http.get<PosVendaGerencial>(`${this.base}/pos_venda/gerencial`, { params });
  }
  getPosVendaResumo() { return this.http.get<{resumo:any;por_tipo:any[];por_situacao:any[]}>(`${this.base}/pos_venda/resumo`); }
 
  // ─── USUÁRIOS ─────────────────────────────────────────────────────────
  
  getUsuarios(filtros?: {
    busca?: string;
    perfil_id?: string;
    ativo?: boolean;
  }) {
    let params = new HttpParams();
 
    if (filtros?.busca) {
      params = params.set('busca', filtros.busca);
    }
 
    if (filtros?.perfil_id) {
      params = params.set('perfil_id', filtros.perfil_id);
    }
 
    if (filtros?.ativo !== undefined) {
      params = params.set('ativo', String(filtros.ativo));
    }
 
    return this.http.get<ApiResponse<Usuario>>(
      `${this.base}/usuarios/api`,
      { params }
    );
  }
 
  /**
   * Obtém um usuário específico
   */
  getUsuario(id: number) {
    return this.http.get<Usuario>(
      `${this.base}/usuarios/api/${id}`
    );
  }
 
  /**
   * Cria um novo usuário
   */
  criarUsuario(data: CreateUsuarioRequest) {
    return this.http.post<Usuario>(
      `${this.base}/usuarios/api`,
      data
    );
  }
 
  /**
   * Atualiza um usuário existente
   */
  atualizarUsuario(id: number, data: UpdateUsuarioRequest) {
    return this.http.put<Usuario>(
      `${this.base}/usuarios/api/${id}`,
      data
    );
  }
 
  /**
   * Ativa ou desativa um usuário
   */
  toggleAtivoUsuario(id: number, ativo: boolean) {
    return this.http.patch<Usuario>(
      `${this.base}/usuarios/api/${id}/ativo`,
      { ativo }
    );
  }
 
  /**
   * Reseta a senha de um usuário
   */
  resetarSenhaUsuario(id: number, novaSenha: string) {
    return this.http.post<{ message: string }>(
      `${this.base}/usuarios/api/${id}/reset-senha`,
      { nova_senha: novaSenha }
    );
  }
 
  /**
   * Deleta um usuário (soft delete)
   */
  deletarUsuario(id: number) {
    return this.http.delete<{ message: string }>(
      `${this.base}/usuarios/api/${id}`
    );
  }
 
  // ─── PERMISSÕES ───────────────────────────────────────────────────────
  
  /**
   * Obtém lista de perfis
   */
  getPerfis(todosTenants = false) {
    return this.http.get<PermissoesResponse>(
      `${this.base}/permissoes/api/perfis`,
      { params: todosTenants ? { todos_tenants: true } : {} }
    );
  }
 
  /**
   * Obtém um perfil específico com permissões
   */
  getPerfil(id: number) {
    return this.http.get<Perfil & { permissoes: Permissao[] }>(
      `${this.base}/permissoes/api/perfis/${id}`
    );
  }
 
  /**
   * Cria um novo perfil
   */
  criarPerfil(data: CreatePerfilRequest) {
    return this.http.post<Perfil>(
      `${this.base}/permissoes/api/perfis`,
      data
    );
  }
 
  /**
   * Atualiza um perfil existente
   */
  atualizarPerfil(id: number, data: UpdatePerfilRequest) {
    return this.http.put<Perfil>(
      `${this.base}/permissoes/api/perfis/${id}`,
      data
    );
  }
 
  /**
   * Deleta um perfil
   */
  deletarPerfil(id: number) {
    return this.http.delete<{ message: string }>(
      `${this.base}/permissoes/api/perfis/${id}`
    );
  }
 
  /**
   * Obtém recursos/módulos disponíveis
   */
  getRecursos() {
    return this.http.get<{
      recursos: Array<{
        recurso: string;
        label: string;
        categoria: string;
      }>;
    }>(`${this.base}/permissoes/api/recursos`);
  }
 
  /**
   * Obtém categorias de recursos
   */
  getCategorias() {
    return this.http.get<{
      categorias: string[];
    }>(`${this.base}/permissoes/api/categorias`);
  }

  getInadimplencia(dataInicio?: string, dataFim?: string) {
    let params = new HttpParams();

    if (dataInicio) {
      params = params.set('data_inicio', dataInicio);
    }

    if (dataFim) {
      params = params.set('data_fim', dataFim);
    }

    return this.http.get<ApiResponse<InadimplenciaApiItem>>(
      `${this.base}/financeiro/inadimplencia`,
      { params }
    );
  }

  private estoqueParams(filtros: EstoqueFiltros = {}): HttpParams {
    let params = new HttpParams();

    for (const codigo of filtros.id_empresa ?? []) {
      params = params.append('id_empresa', String(codigo));
    }
    if (filtros.sem_empresas) params = params.set('sem_empresas', 'true');
    if (filtros.busca?.trim()) params = params.set('busca', filtros.busca.trim());
    if (filtros.categoria?.trim()) params = params.set('categoria', filtros.categoria.trim());
    if (filtros.grupo?.trim()) params = params.set('grupo', filtros.grupo.trim());
    for (const categoria of filtros.categorias ?? []) params = params.append('categorias', categoria);
    for (const grupo of filtros.grupos ?? []) params = params.append('grupos', grupo);
    if (filtros.status) params = params.set('status', filtros.status);
    if (filtros.pagina != null) params = params.set('pagina', String(filtros.pagina));
    if (filtros.limite != null) params = params.set('limite', String(filtros.limite));
    if (filtros.ordenar) params = params.set('ordenar', filtros.ordenar);
    if (filtros.direcao) params = params.set('direcao', filtros.direcao);
    return params;
  }

  getEstoque(filtros: EstoqueFiltros = {}) {
    return this.http.get<EstoquePaginaResponse>(
      `${this.base}/estoque/atual`,
      { params: this.estoqueParams(filtros) }
    );
  }

  getEstoqueResumo(filtros: EstoqueFiltros = {}) {
    return this.http.get<EstoqueResumoResponse>(
      `${this.base}/estoque/resumo`,
      { params: this.estoqueParams(filtros) }
    );
  }

  getEstoqueOpcoes(filtros: Pick<EstoqueFiltros, 'id_empresa' | 'sem_empresas'>) {
    return this.http.get<EstoqueOpcoes>(`${this.base}/estoque/filtros`, { params: this.estoqueParams(filtros) });
  }

  private estoqueVeiculosParams(filtros: EstoqueVeiculoFiltros = {}): HttpParams {
    let params = new HttpParams();
    for (const codigo of filtros.id_empresa ?? []) {
      params = params.append('id_empresa', String(codigo));
    }
    if (filtros.sem_empresas) params = params.set('sem_empresas', 'true');
    if (filtros.saldo) params = params.set('saldo', filtros.saldo);
    if (filtros.busca?.trim()) params = params.set('busca', filtros.busca.trim());
    if (filtros.situacao) params = params.set('situacao', filtros.situacao);
    if (filtros.disponibilidade) params = params.set('disponibilidade', filtros.disponibilidade);
    if (filtros.modelo?.trim()) params = params.set('modelo', filtros.modelo.trim());
    for (const marca of filtros.marcas ?? []) params = params.append('marcas', marca);
    for (const modelo of filtros.modelos ?? []) params = params.append('modelos', modelo);
    for (const par of filtros.marca_modelos ?? []) params = params.append('marca_modelos', par);
    if (filtros.ano != null) params = params.set('ano', String(filtros.ano));
    if (filtros.reservado != null) params = params.set('reservado', String(filtros.reservado));
    if (filtros.consignado != null) params = params.set('consignado', String(filtros.consignado));
    if (filtros.pagina != null) params = params.set('pagina', String(filtros.pagina));
    if (filtros.limite != null) params = params.set('limite', String(filtros.limite));
    return params;
  }

  getEstoqueVeiculos(filtros: EstoqueVeiculoFiltros = {}) {
    return this.http.get<EstoqueVeiculosPagina>(
      `${this.base}/estoque_veiculos/atual`,
      { params: this.estoqueVeiculosParams(filtros) }
    );
  }

  getEstoqueVeiculosResumo(filtros: EstoqueVeiculoFiltros = {}) {
    return this.http.get<EstoqueVeiculosResumo>(
      `${this.base}/estoque_veiculos/resumo`,
      { params: this.estoqueVeiculosParams(filtros) }
    );
  }

  getEstoqueVeiculosOpcoes(filtros: Pick<EstoqueVeiculoFiltros, 'id_empresa' | 'sem_empresas'>) {
    return this.http.get<EstoqueVeiculosOpcoes>(`${this.base}/estoque_veiculos/filtros`, {
      params: this.estoqueVeiculosParams(filtros),
    });
  }

  getReceber(dataInicio?: string, dataFim?: string) {
    let params = new HttpParams();

    if(dataInicio) {
      params = params.set('data_inicio', dataInicio);
    }

    if(dataFim) {
      params = params.set('data_fim', dataFim);
    }

    return this.http.get<ApiResponse<TaxaApiItem>>(
      `${this.base}/financeiro/receber`,
      { params }
    );
  }

  getPagar(dataInicio?: string, dataFim?: string) {
    let params = new HttpParams();

    if(dataInicio) {
      params = params.set('data_inicio', dataInicio);
    }

    if(dataFim) {
      params = params.set('data_fim', dataFim);
    }

    return this.http.get<ApiResponse<TaxaApiItem>>(
      `${this.base}/financeiro/pagar`,
      { params }
    );
  }

  getPmp(dataInicio?: string, dataFim?: string) {
    let params = new HttpParams();

    if (dataInicio) {
      params = params.set('data_inicio', dataInicio);
    }

    if (dataFim) {
      params = params.set('data_fim', dataFim);
    }

    return this.http.get<ApiResponse<PmpApiItem>>(
      `${this.base}/financeiro/pmp`,
      { params }
    );
  }

  getPmr(dataInicio?: string, dataFim?: string) {
    let params = new HttpParams();

    if (dataInicio) {
      params = params.set('data_inicio', dataInicio);
    }

    if (dataFim) {
      params = params.set('data_fim', dataFim);
    }

    return this.http.get<ApiResponse<PmrApiItem>>(
      `${this.base}/financeiro/pmr`,
      { params }
    );
  }

  private _params(base: Record<string, string | boolean>, idPessoa = ''): Record<string, string | boolean> {
    return idPessoa ? { ...base, id_pessoa: idPessoa } : base;
  }

  // ── DRE ──
  getDre(inicio: string, fim: string, incluirAbertos = true, idPessoa = '') {
    return this.http.get<ApiResponse<DreItem>>(`${this.base}/financeiro/dre`, {
      params: this._params({ data_inicio: inicio, data_fim: fim, incluir_abertos: incluirAbertos }, idPessoa),
    });
  }
  getDreTitulos(classificacao: string, inicio: string, fim: string, incluirAbertos = true, idPessoa = '') {
    return this.http.get<ApiResponse<DreTitulo>>(`${this.base}/financeiro/dre/titulos`, {
      params: this._params({ classificacao, data_inicio: inicio, data_fim: fim, incluir_abertos: incluirAbertos }, idPessoa),
    });
  }
  getDreDespesasMensal(inicio: string, fim: string, incluirAbertos = true, idPessoa = '') {
    return this.http.get<ApiResponse<DreDespesaMes>>(`${this.base}/financeiro/despesas-mensal`, {
      params: this._params({ data_inicio: inicio, data_fim: fim, incluir_abertos: incluirAbertos }, idPessoa),
    });
  }

  // ── FCP ──
  getFcp(inicio: string, fim: string, idPessoa = '') {
    return this.http.get<ApiResponse<FcpItem>>(`${this.base}/financeiro/fcp`, {
      params: this._params({ data_inicio: inicio, data_fim: fim }, idPessoa),
    });
  }
  getFcpTitulos(classificacao: string, inicio: string, fim: string, idPessoa = '') {
    // ⚠️ caminho que o seu back-end expõe (você estava usando /financeiro/titulos)
    return this.http.get<ApiResponse<FcpTitulo>>(`${this.base}/financeiro/fcp/titulos`, {
      params: this._params({ classificacao, data_inicio: inicio, data_fim: fim }, idPessoa),
    });
  }
  getFcpPagar(inicio: string, fim: string, idPessoa = '') {
    return this.http.get<ApiResponse<FcpTituloTable>>(`${this.base}/financeiro/fcp/pagar`, {
      params: this._params({ data_inicio: inicio, data_fim: fim }, idPessoa),
    });
  }

  // ── FLUXO DE CAIXA ──
  getFluxoCaixa(inicio: string, fim: string) {
    return this.http.get<ApiResponse<FluxoCaixaItem>>(`${this.base}/financeiro/fluxo-caixa`, {
      params: { data_inicio: inicio, data_fim: fim },
    });
  }
  getFluxoCaixaTitulos(classificacao: string, inicio: string, fim: string) {
    return this.http.get<ApiResponse<FluxoCaixaTitulo>>(`${this.base}/financeiro/fluxo-caixa/titulos`, {
      params: { classificacao, data_inicio: inicio, data_fim: fim },
    });
  }
 

  // ── Filtro de pessoas ──
  getPessoasFiltro(inicio: string, fim: string) {
      return this.http.get<ApiResponse<FiltroOpcao>>(`${this.base}/financeiro/pessoas`, {
        params: { data_inicio: inicio, data_fim: fim },
    });
  }

  enviarCobranca(payload: EnvioCobrancaPayload) {
    return this.http.post<RespostaEnvio>(
      `${this.base}/cobrancas/enviar`,
      payload
    );
  }

  enviarWhatsapp(idPessoa: number, mensagem?: string) {
    return this.http.post<RespostaEnvio>(
      `${this.base}/cobrancas/enviar-whatsapp/${idPessoa}`,
      { mensagem }
    );
  }

  enviarEmail(idPessoa: number, mensagem?: string) {
    return this.http.post<RespostaEnvio>(
      `${this.base}/cobrancas/enviar-email/${idPessoa}`,
      { mensagem }
    );
  }

  getHistoricoCobrancas(idPessoa?: number) {
    let params = new HttpParams();
    if (idPessoa) params = params.set('id_pessoa', idPessoa);
    return this.http.get<ApiResponse<any>>(
      `${this.base}/cobrancas/historico`,
      { params }
    );
  }
  
    // ─── EQUIPAMENTOS ───────────────────────────────────────────────────────

  getEquipamentos(filtros?: {
    tipo?: number;
    empresa?: number;
    departamento?: number;
    colaborador?: number;
    busca?: string;
    ativo?: boolean;
    skip?: number;
    limit?: number;
  }) {
    let params = new HttpParams();

    if (filtros?.tipo != null) params = params.set('tipo', filtros.tipo);
    if (filtros?.empresa != null) params = params.set('empresa', filtros.empresa);
    if (filtros?.departamento != null) params = params.set('departamento', filtros.departamento);
    if (filtros?.colaborador != null) params = params.set('colaborador', filtros.colaborador);
    if (filtros?.busca) params = params.set('busca', filtros.busca);
    if (filtros?.ativo != null) params = params.set('ativo', String(filtros.ativo));
    if (filtros?.skip != null) params = params.set('skip', filtros.skip);
    if (filtros?.limit != null) params = params.set('limit', filtros.limit);

    return this.http.get<EquipamentoListaResponse>(
      `${this.base}/api/equipamentos`,
      { params }
    );
  }

  getEquipamento(id: number) {
    return this.http.get<EquipamentoApiItem>(`${this.base}/api/equipamentos/${id}`);
  }

  getResumoEquipamentos() {
    return this.http.get<ResumoEquipamentos>(`${this.base}/api/equipamentos/resumo`);
  }

  getHistoricoEquipamento(id: number) {
    return this.http.get<MovimentacaoItem[]>(`${this.base}/api/equipamentos/${id}/historico`);
  }

  criarEquipamento(data: EquipamentoPayload) {
    return this.http.post<EquipamentoApiItem>(`${this.base}/api/equipamentos`, data);
  }

  atualizarEquipamento(id: number, data: EquipamentoPayload) {
    return this.http.put<EquipamentoApiItem>(`${this.base}/api/equipamentos/${id}`, data);
  }

  excluirEquipamento(id: number) {
    return this.http.delete<void>(`${this.base}/api/equipamentos/${id}`);
  }

  vincularEquipamento(id: number, idColaborador: number, observacao?: string) {
    return this.http.post<EquipamentoApiItem>(
      `${this.base}/api/equipamentos/${id}/vincular`,
      { id_colaborador: idColaborador, observacao }
    );
  }

  devolverEquipamento(id: number, observacao?: string) {
    return this.http.post<EquipamentoApiItem>(
      `${this.base}/api/equipamentos/${id}/devolver`,
      { observacao }
    );
  }

  // ─── DROPDOWNS (equipamentos) ────────────────────────────────────────────

  getTiposEquipamento() {
    return this.http.get<DropdownItem[]>(`${this.base}/api/tipos-equipamento`);
  }

  getMarcas() {
    return this.http.get<DropdownItem[]>(`${this.base}/api/marcas`);
  }

  getModelos(idMarca?: number) {
    let params = new HttpParams();
    if (idMarca != null) params = params.set('id_marca', idMarca);
    return this.http.get<DropdownItem[]>(`${this.base}/api/modelos`, { params });
  }

  getToners() {
    return this.http.get<DropdownItem[]>(`${this.base}/api/toners`);
  }

  getDepartamentos() {
    return this.http.get<DropdownItem[]>(`${this.base}/api/departamentos`);
  }

  getEmpresasDropdown() {
    return this.http.get<DropdownItem[]>(`${this.base}/api/empresas`);
  }

  getMonitoresDisponiveis() {
    return this.http.get<DropdownItem[]>(`${this.base}/api/monitores-disponiveis`);
  }

  // ─── COLABORADORES ───────────────────────────────────────────────────────

  getColaboradoresDropdown(busca?: string) {
    let params = new HttpParams();
    if (busca) params = params.set('busca', busca);
    params = params.set('colaborador', 'true').set('skip', '0').set('limit', '50');

    return this.http
      .get<PessoaListaResponse>(`${this.base}/api/pessoas`, { params })
      .pipe(map(res => res.itens.map(p => ({ id: p.id, nome: p.nome }))));
  }

  getEquipamentosDoColaborador(idColaborador: number) {
    return this.http.get<EquipamentoApiItem[]>(
      `${this.base}/api/colaboradores/${idColaborador}/equipamentos`
    );
  }

  // ─── CHIPS ───────────────────────────────────────────────────────────────

  getChips(filtros?: { empresa?: number; colaborador?: number; busca?: string; skip?: number; limit?: number }) {
    let params = new HttpParams();
    if (filtros?.empresa != null) params = params.set('empresa', filtros.empresa);
    if (filtros?.colaborador != null) params = params.set('colaborador', filtros.colaborador);
    if (filtros?.busca) params = params.set('busca', filtros.busca);
    if (filtros?.skip != null) params = params.set('skip', filtros.skip);
    if (filtros?.limit != null) params = params.set('limit', filtros.limit);

    return this.http.get<ChipApiItem[]>(`${this.base}/api/chips`, { params });
  }

  criarChip(data: ChipPayload) {
    return this.http.post<ChipApiItem>(`${this.base}/api/chips`, data);
  }

  atualizarChip(id: number, data: ChipPayload) {
    return this.http.put<ChipApiItem>(`${this.base}/api/chips/${id}`, data);
  }

  excluirChip(id: number) {
    return this.http.delete<void>(`${this.base}/api/chips/${id}`);
  }

  vincularChip(id: number, idColaborador: number, observacao?: string) {
    return this.http.post<ChipApiItem>(`${this.base}/api/chips/${id}/vincular`, {
      id_colaborador: idColaborador,
      observacao,
    });
  }

  devolverChip(id: number, observacao?: string) {
    return this.http.post<ChipApiItem>(`${this.base}/api/chips/${id}/devolver`, { observacao });
  }

  getHistoricoChip(id: number) {
    return this.http.get<MovimentacaoItem[]>(`${this.base}/api/chips/${id}/historico`);
  }

  private cadastroSimplesUrl(recurso: 'marcas' | 'modelos' | 'toners' | 'departamentos', id?: number) {
    return id != null ? `${this.base}/api/${recurso}/${id}` : `${this.base}/api/${recurso}`;
  }

  listarCadastroSimples(recurso: 'marcas' | 'modelos' | 'toners' | 'departamentos', busca?: string) {
    let params = new HttpParams();
    if (busca) params = params.set('busca', busca);
    return this.http.get<DropdownItem[]>(this.cadastroSimplesUrl(recurso), { params });
  }

  criarCadastroSimples(recurso: 'marcas' | 'modelos' | 'toners' | 'departamentos', nome: string) {
    return this.http.post<DropdownItem>(this.cadastroSimplesUrl(recurso), { nome });
  }

  atualizarCadastroSimples(recurso: 'marcas' | 'modelos' | 'toners' | 'departamentos', id: number, nome: string) {
    return this.http.put<DropdownItem>(this.cadastroSimplesUrl(recurso, id), { nome });
  }

  excluirCadastroSimples(recurso: 'marcas' | 'modelos' | 'toners' | 'departamentos', id: number) {
    return this.http.delete<void>(this.cadastroSimplesUrl(recurso, id));
  }

  // ─── EMPRESAS (cadastro) ──────────────────────────────────────────────────

  listarEmpresasCadastro(busca?: string) {
    let params = new HttpParams();
    if (busca) params = params.set('busca', busca);

    return this.http
      .get<EmpresaListaResponse>(`${this.base}/api/empresas-admin`, { params })
      .pipe(map(res => res.empresas));
  }

  criarEmpresa(data: EmpresaCreatePayload) {
    return this.http.post<EmpresaApiItem>(`${this.base}/api/empresas`, data);
  }

  atualizarEmpresa(codigoEmpresa: number, data: EmpresaUpdatePayload) {
    return this.http.put<EmpresaApiItem>(`${this.base}/api/empresas/${codigoEmpresa}`, data);
  }

  excluirEmpresa(codigoEmpresa: number) {
    return this.http.delete<void>(`${this.base}/api/empresas/${codigoEmpresa}`);
  }

  listarPessoas(filtros?: {
    busca?: string;
    colaborador?: boolean;
    skip?: number;
    limit?: number;
  }) {
    let params = new HttpParams();

    if (filtros?.busca) {
      params = params.set('busca', filtros.busca);
    }

    if (filtros?.colaborador != null) {
      params = params.set('colaborador', String(filtros.colaborador));
    }

    if (filtros?.skip != null) {
      params = params.set('skip', String(filtros.skip));
    }

    if (filtros?.limit != null) {
      params = params.set('limit', String(filtros.limit));
    }

    return this.http.get<PessoaListaResponse>(
      `${this.base}/api/pessoas`,
      { params }
    );
  }


  obterPessoa(id: number) {
    return this.http.get<PessoaApiItem>(
      `${this.base}/api/pessoas/${id}`
    );
  }

  tornarColaborador(cpf_cnpj: string) {
    return this.http.post<PessoaApiItem>(
      `${this.base}/api/pessoas/${encodeURIComponent(cpf_cnpj)}/colaborador`,
      {}
    );
  }


  excluirPessoa(id: number) {
    return this.http.delete<void>(
      `${this.base}/api/pessoas/${id}`
    );
  }

  
  // ─── Avisos (cadastro) ──────────────────────────────────────────────────

  getAvisos() {
    return this.http.get<ApiResponse<Aviso>>(`${this.base}/home/avisos`);
  }
  getStatusIntegracoes() {
    return this.http.get<ApiResponse<StatusIntegracao>>(`${this.base}/home/integracoes`);
  }
  
  // administração de avisos
  getAvisosAdmin() {
    return this.http.get<ApiResponse<AvisoAdmin>>(`${this.base}/home/admin/avisos`);
  }
  salvarAviso(a: AvisoAdmin) {
    const corpo = { titulo: a.titulo, tag: a.tag, publicar_de: a.publicar_de, publicar_ate: a.publicar_ate, ativo: a.ativo };
    return a.id
      ? this.http.put(`${this.base}/home/admin/avisos/${a.id}`, corpo)
      : this.http.post(`${this.base}/home/admin/avisos`, corpo);
  }
  excluirAviso(id: number) {
    return this.http.delete(`${this.base}/home/admin/avisos/${id}`);
  }

  // ─── TERMOS DE RESPONSABILIDADE ──────────────────────────────────────────

  getTermoModelos(incluirInativos = false) {
    return this.http.get<TermoModelo[]>(`${this.base}/api/termos/modelos`, {
      params: { incluir_inativos: String(incluirInativos) },
    });
  }

  getTermoCampos() {
    return this.http.get<CamposTermoResponse>(`${this.base}/api/termos/campos`);
  }

  baixarTermoModelo(id: number) {
    return this.http.get(`${this.base}/api/termos/modelos/${id}/download`, { responseType: 'blob' });
  }

  criarTermoModelo(slug: string, nome: string, descricao: string, arquivo: File) {
    const fd = new FormData();
    fd.append('slug', slug);
    fd.append('nome', nome);
    if (descricao) fd.append('descricao', descricao);
    fd.append('arquivo', arquivo);
    return this.http.post<TermoModelo>(`${this.base}/api/termos/modelos`, fd);
  }

  substituirTermoModelo(id: number, arquivo: File) {
    const fd = new FormData();
    fd.append('arquivo', arquivo);
    return this.http.put<TermoModelo>(`${this.base}/api/termos/modelos/${id}/arquivo`, fd);
  }

  desativarTermoModelo(id: number) {
    return this.http.delete<void>(`${this.base}/api/termos/modelos/${id}`);
  }

  getEmpresaTermo(codigo: number) {
    return this.http.get<EmpresaTermo>(`${this.base}/api/termos/empresas/${codigo}`);
  }

  salvarEmpresaTermo(codigo: number, dados: EmpresaTermoDados) {
    return this.http.put<EmpresaTermo>(`${this.base}/api/termos/empresas/${codigo}`, dados);
  }

  gerarTermo(payload: GerarTermoPayload) {
    return this.http.post(`${this.base}/api/termos/gerar`, payload, { responseType: 'blob' });
  }

  getTermosEmitidos(colaborador?: number) {
    const params: Record<string, string> = { limit: '100' };
    if (colaborador != null) params['colaborador'] = String(colaborador);
    return this.http.get<TermoEmitido[]>(`${this.base}/api/termos/emitidos`, { params });
  }

  baixarTermoEmitido(id: number) {
    return this.http.get(`${this.base}/api/termos/emitidos/${id}/download`, { responseType: 'blob' });
  }

  subirTermoAssinado(id: number, arquivo: File) {
    const fd = new FormData();
    fd.append('arquivo', arquivo);
    return this.http.post<void>(`${this.base}/api/termos/emitidos/${id}/assinado`, fd);
  }

  baixarTermoAssinado(id: number) {
    return this.http.get(`${this.base}/api/termos/emitidos/${id}/assinado`, { responseType: 'blob' });
  }
 
}
