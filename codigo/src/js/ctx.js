// Contexto compartilhado entre os módulos.
import { isoDate, mkOf } from './util.js';

export const ctx = {
  S: null, // estado (core + months)
  ui: {
    tab: 'caixa', // 'caixa' | 'planejamento'
    mk: mkOf(isoDate()), // mês aberto (o mesmo nas duas abas)
    animate: true,
  },
  render: () => {},
};

export const today = () => isoDate();
export const curMk = () => mkOf(isoDate());
