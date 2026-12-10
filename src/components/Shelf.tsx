import { useMemo, useState } from 'react';
import type { Link } from '../types';
import { useStore } from '../store';
import { patchItem, toast } from '../actions';
import { shelfItems } from '../lib/shelf';
import { isoDay } from '../lib/filters';
import { listStats, ordered } from '../lib/notes';
import { GalleryCard } from './GalleryCard';
import { IcoCheck, IcoChevron } from './icons';

const KEY = 'disorder.shelf';
const readOpen = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };

/** "Salvos hoje", "Salvos ontem" ou "Salvos em 5 de dez". */
function dayLabel(day: string): string {
  const now = Date.now();
  if (day === isoDay(now)) return 'Salvos hoje';
  if (day === isoDay(now - 864e5)) return 'Salvos ontem';
  const [y, m, d] = day.split('-').map(Number);
  return 'Salvos em ' + new Date(y, m - 1, d).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '');
}

/** Itens em aberto do cartão grande: marcar aqui grava, sem abrir o item. Mostra até 3 e quantos faltam. */
function Todo({ link: l }: { link: Link }) {
  const items = ordered((l.lista || []).filter(i => i.t.trim())).filter(i => !i.ok);
  const { total, done } = listStats(l);
  if (!items.length) return null;
  // Marcado some da faixa na hora, então o aviso traz o Desfazer.
  const toggle = (id: string) => {
    const before = l.lista || [];
    patchItem(l.id, { lista: before.map(i => (i.id === id ? { ...i, ok: !i.ok } : i)) });
    toast('Item feito.', 'Desfazer', () => patchItem(l.id, { lista: before }));
  };
  return (
    <div className="sh-todo">
      <ul>
        {items.slice(0, 3).map(i => (
          <li key={i.id}>
            <button type="button" role="checkbox" aria-checked={i.ok} className="sh-ck" onClick={() => toggle(i.id)}>
              <span className="peek-box" aria-hidden="true">{i.ok && <IcoCheck />}</span><span className="sh-t">{i.t}</span>
            </button>
          </li>
        ))}
      </ul>
      <span className="sh-n">{done} de {total} feitos{items.length > 3 ? ', mais ' + (items.length - 3) + ' em aberto' : ''}</span>
    </div>
  );
}

/**
 * Faixa Para agora, no topo do Tudo: listas com item em aberto e o último dia em que você salvou algo, em cartões maiores.
 * É um atalho, a grade de baixo continua igual. Some com busca, filtro e quando não há nada.
 */
export function Shelf() {
  const links = useStore(s => s.links), folders = useStore(s => s.folders), sel = useStore(s => s.sel);
  const flash = useStore(s => s.flash), loadingIds = useStore(s => s.loading);
  const { items, day } = useMemo(() => shelfItems(links), [links]);
  const [open, setOpen] = useState(readOpen);
  if (!items.length) return null;
  const hasList = items.some(l => listStats(l).done < listStats(l).total);
  const meta = [hasList ? 'Listas em aberto' : '', day ? dayLabel(day) : ''].filter(Boolean).join(' e ').toLowerCase().replace(/^./, c => c.toUpperCase());
  const flip = () => { const v = !open; setOpen(v); try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* sem armazenamento */ } };
  const picked = new Set(sel), busy = new Set(loadingIds);
  return (
    <section className={'shelf' + (open ? '' : ' closed')} aria-labelledby="shelf-h">
      <div className="sh-head">
        <h2 id="shelf-h">Para agora <span className="sh-c">{items.length}</span></h2>
        {open && <span className="sh-meta">{meta}</span>}
        <button type="button" className="btn ghost sm sh-tog" aria-expanded={open} aria-controls="shelf-row" onClick={flip}>
          {open ? 'Esconder' : 'Mostrar'}<span className="sh-chev" aria-hidden="true"><IcoChevron /></span>
        </button>
      </div>
      {open && (
        <div className="sh-row" id="shelf-row" role="list">
          {items.map(l => (
            <div key={l.id} className="sh-card" role="listitem">
              <GalleryCard link={l} folders={folders} selected={picked.has(l.id)} flash={flash === l.id} loading={busy.has(l.id)} selecting={sel.length > 0} big />
              <Todo link={l} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
