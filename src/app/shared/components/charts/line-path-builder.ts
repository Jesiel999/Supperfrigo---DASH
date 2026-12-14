import { ChartGeometry } from './chart-geometry';
import { PontoLinha } from '../../models/graficos.models';

export class LinePathBuilder {
  constructor(private readonly geometry: ChartGeometry) {}

  private segmentos(pontos: PontoLinha[], minVal: number, maxVal: number): [number, number][][] {
    const segmentos: [number, number][][] = [];
    let segmento: [number, number][] = [];
    pontos.forEach((ponto, i) => {
      if (ponto.valor === null) {
        if (segmento.length) segmentos.push(segmento);
        segmento = [];
      } else {
        segmento.push([this.geometry.toX(i, pontos.length), this.geometry.toY(ponto.valor, minVal, maxVal)]);
      }
    });
    if (segmento.length) segmentos.push(segmento);
    return segmentos;
  }

  buildLine(pontos: PontoLinha[], minVal: number, maxVal: number): string {
    return this.segmentos(pontos, minVal, maxVal).map(segmento => {
      if (segmento.length === 1) return `M${segmento[0]} L${segmento[0]}`;
      return `M${segmento.join(' L')}`;
    }).join(' ');
  }

  buildArea(pontos: PontoLinha[], minVal: number, maxVal: number): string {
    const baseline = this.geometry.toY(0, minVal, maxVal);
    return this.segmentos(pontos, minVal, maxVal).map(segmento => {
      const primeiro = segmento[0][0];
      const ultimo = segmento[segmento.length - 1][0];
      return `M${segmento.join(' L')} L${ultimo},${baseline} L${primeiro},${baseline} Z`;
    }).join(' ');
  }
}
