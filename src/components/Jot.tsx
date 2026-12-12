import { useEffect, useRef, useState } from 'react';
import type { Link } from '../types';
import { patchItem } from '../actions';
import { newItem } from '../lib/notes';
import { IcoChecklist, IcoNote, IcoX } from './icons';

type Mode = 'item' | 'nota';

/**
 * Anotar enquanto vê: dois botões na janela do link, Adicionar nota e Adicionar lista.
 * Cada um abre o campo; Enter grava neste link e o campo continua aberto para a próxima linha.
 */
export function Jot({ link: l }: { link: Link }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [txt, setTxt] = useState(''), [done, setDone] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(''), 2500); return () => clearTimeout(t); }, [done]);
  useEffect(() => { if (mode) input.current?.focus(); }, [mode]);

  const add = () => {
    const t = txt.trim();
    if (!t || !mode) return;
    if (mode === 'item') patchItem(l.id, { lista: [...(l.lista || []).filter(i => i.t.trim()), newItem(t)] });
    else patchItem(l.id, { nota: l.nota.trim() ? l.nota.replace(/\s+$/, '') + '\n' + t : t });
    setTxt('');
    setDone(mode === 'item' ? 'Item adicionado' : 'Nota adicionada');
    input.current?.focus();
  };

  if (!mode) {
    return (
      <div className="jot jot-btns" role="group" aria-label="Anotar">
        <button type="button" className="btn outline sm" onClick={() => setMode('nota')}><IcoNote />Adicionar nota</button>
        <button type="button" className="btn outline sm" onClick={() => setMode('item')}><IcoChecklist />Adicionar lista</button>
      </div>
    );
  }
  return (
    <form className="jot" onSubmit={e => { e.preventDefault(); add(); }} aria-label={mode === 'item' ? 'Adicionar item na lista' : 'Adicionar nota'}>
      <div className="jot-row">
        <span className="inw jot-in"><input ref={input} type="text" value={txt} maxLength={500} enterKeyHint="send" autoComplete="off"
          placeholder={mode === 'item' ? 'Item da lista' : 'Escreva a nota'} aria-label={mode === 'item' ? 'Item da lista' : 'Nota'}
          onChange={e => setTxt(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setMode(null); setTxt(''); } }} /></span>
        <button type="submit" className="btn primary sm" disabled={!txt.trim()}>Adicionar</button>
        <button type="button" className="btn ghost sm icon" aria-label="Fechar" title="Fechar" onClick={() => { setMode(null); setTxt(''); }}><IcoX /></button>
      </div>
      <span className="jot-ok" role="status" aria-live="polite">{done}</span>
    </form>
  );
}
