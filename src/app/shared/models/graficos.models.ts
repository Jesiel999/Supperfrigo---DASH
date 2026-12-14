export interface Serie {
  id: string;                         
  label: string;                       
  cor: string;                         
  formatador: 'currency' | 'number' | 'percent';
  pontos: PontoGrafico[];
}

export interface PontoGrafico {
  data: string;
  valor: number;
}

export type PontoLinha = Omit<PontoGrafico, 'valor'> & { valor: number | null };
export type SerieLinha = Omit<Serie, 'pontos'> & { pontos: PontoLinha[] };
