import test from 'node:test';
import assert from 'node:assert/strict';
import { agruparCustos, dentroDaFaixa, porMes, resumirCustos } from '../src/app/pages/planejamento/custos-analise.ts';

const dados = [
  { competencia: '2027-01-01', grupo: 'A', previsto: 50.15, realizado: null },
  { competencia: '2027-01-01', grupo: 'B', previsto: 12.10, realizado: 0 },
  { competencia: '2027-12-01', grupo: 'A', previsto: 10.20, realizado: 11.30 },
];

test('limites inclusivos e ausência de lançamento', () => {
  assert.equal(dentroDaFaixa(null, null, null), true);
  assert.equal(dentroDaFaixa(null, 0, null), false);
  assert.equal(dentroDaFaixa(0, 0, 0), true);
  assert.equal(dentroDaFaixa(10, null, 10), true);
  assert.equal(dentroDaFaixa(10.01, 0, 10), false);
});

test('diferença considera apenas os lançados, inclusive o zero', () => {
  assert.deepEqual(resumirCustos(dados), {
    cobrancas: 3, pendentes: 1, previsto: 72.45, realizado: 11.30, diferenca: -11,
  });
  assert.equal(resumirCustos(dados.slice(0, 1)).realizado, null);
  assert.equal(resumirCustos([]).diferenca, null);
});

test('competência, agrupamento e totais do relatório respeitam a seleção', () => {
  const meses = porMes(dados);
  assert.equal(meses.length, 12);
  assert.equal(meses[0].previsto, 62.25);
  assert.equal(meses[0].realizado, 0);
  assert.equal(meses[1].realizado, null);
  assert.equal(meses[11].diferenca, 1.10);
  const grupos = agruparCustos(dados.filter(d => d.grupo === 'A'), 'grupo', 'Grupo');
  assert.equal(grupos.length, 1);
  assert.equal(grupos[0]['Valor previsto'], 60.35);
  assert.equal(grupos[0]['Sem realizado'], 1);
});
