import { describe, it, expect } from 'vitest';
import { calcularMesFatura } from '../src/js/utils.js';

describe('calcularMesFatura', () => {
  it('fatura atual quando dia anterior ao fechamento', () => {
    // Hoje dia 4, fechamento dia 5 → fatura de Dezembro/2026
    const { mes, ano } = calcularMesFatura(4, 11, 2026, 5);
    expect(mes).toBe(11);
    expect(ano).toBe(2026);
  });

  it('fatura atual quando dia igual ao fechamento', () => {
    // Hoje dia 5, fechamento dia 5 → fatura de Dezembro/2026
    const { mes, ano } = calcularMesFatura(5, 11, 2026, 5);
    expect(mes).toBe(0);
    expect(ano).toBe(2027);
  });

  it('próxima fatura quando dia posterior ao fechamento', () => {
    // Hoje dia 6, fechamento dia 5 → fatura de Janeiro/2027
    const { mes, ano } = calcularMesFatura(6, 11, 2026, 5);
    expect(mes).toBe(0);
    expect(ano).toBe(2027);
  });

  it('avança apenas o mês quando não é dezembro', () => {
    // Hoje dia 10, fechamento dia 8, mês Outubro/2026 → fatura Novembro/2026
    const { mes, ano } = calcularMesFatura(10, 9, 2026, 8);
    expect(mes).toBe(10);
    expect(ano).toBe(2026);
  });

  it('fatura no mesmo mês quando dia anterior ao fechamento em meio ao ano', () => {
    // Hoje dia 3, fechamento dia 10, mês Junho/2026 → fatura Junho/2026
    const { mes, ano } = calcularMesFatura(3, 5, 2026, 10);
    expect(mes).toBe(5);
    expect(ano).toBe(2026);
  });

  it('virada de ano: novembro com fechamento ultrapassado → dezembro', () => {
    // Hoje dia 20, fechamento dia 15, mês Novembro/2026 → fatura Dezembro/2026
    const { mes, ano } = calcularMesFatura(20, 10, 2026, 15);
    expect(mes).toBe(11);
    expect(ano).toBe(2026);
  });
});
