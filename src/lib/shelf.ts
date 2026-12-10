import type { Link } from '../types';
import { isArch, isoDay } from './filters';
import { listStats } from './notes';

/** Máximo de cartões na faixa Para agora. Mais que isso vira uma segunda grade. */
export const SHELF_MAX = 8;

const pending = (l: Link) => { const s = listStats(l); return s.total > 0 && s.done < s.total; };

/**
 * O que está vivo agora: listas com item em aberto (as mais novas primeiro) e tudo do último dia em que algo foi salvo.
 * Arquivado nunca entra: arquivar é o jeito de tirar uma lista esquecida daqui.
 */
export function shelfItems(links: Link[]): { items: Link[]; day: string | null } {
  const live = links.filter(l => !isArch(l));
  if (!live.length) return { items: [], day: null };
  const newest = (a: Link, b: Link) => (b.criadoEm || 0) - (a.criadoEm || 0);
  const lists = live.filter(pending).sort(newest);
  const last = Math.max(...live.map(l => l.criadoEm || 0));
  const day = last ? isoDay(last) : null;
  const recent = day ? live.filter(l => l.criadoEm && isoDay(l.criadoEm) === day).sort(newest) : [];
  const seen = new Set<string>(), items: Link[] = [];
  for (const l of [...lists, ...recent]) {
    if (seen.has(l.id)) continue;
    seen.add(l.id); items.push(l);
    if (items.length === SHELF_MAX) break;
  }
  return { items, day: recent.length ? day : null };
}
