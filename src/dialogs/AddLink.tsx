import { useEffect, useRef, useState } from 'react';
import { useStore, get } from '../store';
import { backToNew, cancelBuild, capture, closeModal, containsLink } from '../actions';
import { Building, PASTE_KEY } from '../components/Header';
import { useKeyboardInset } from '../hooks/useKeyboard';
import { isTouch } from '../hooks/useMedia';
import { IcoBack } from '../components/icons';

/**
 * Novo link em tela cheia, como Nota e Lista: um campo para colar e, logo abaixo, os passos e o "Confira e salve".
 * Sem ler a área de transferência sozinho: no iPhone isso abre o balão "Colar" do sistema, que confunde.
 */
export function AddLink() {
  const building = useStore(s => s.building);
  const root = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  const [raw, setRaw] = useState(''), [err, setErr] = useState('');
  const had = useRef<string | null>(null);
  useKeyboardInset(root);
  useEffect(() => {
    document.body.classList.add('locked');
    if (!get().building) input.current?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); back(); } };
    document.addEventListener('keydown', esc, true);
    return () => { document.body.classList.remove('locked'); document.removeEventListener('keydown', esc, true); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Terminou a fila de confirmação: salvo fecha a tela; descartado volta para o campo.
  useEffect(() => {
    if (building) { had.current = building; return; }
    const last = had.current;
    if (!last) return;
    had.current = null;
    if (get().links.some(l => l.id === last)) closeModal();
    else { setRaw(''); setTimeout(() => input.current?.focus({ preventScroll: true }), 30); }
  }, [building]);
  const back = () => { if (get().building) cancelBuild(); backToNew(); };
  const go = (txt: string) => {
    if (!txt.trim()) return;
    if (!containsLink(txt)) { setErr('Isso não parece um link. Copie o endereço e cole aqui.'); return; }
    setErr('');
    if (capture(txt)) { setRaw(''); input.current?.blur(); }
  };
  return (
    <div className="overlay lv-ov" onMouseDown={e => { if (e.target === e.currentTarget) closeModal(); }}>
      <div ref={root} className="lv note add" role="dialog" aria-modal="true" aria-labelledby="add-h">
        <div className="lv-top">
          <button type="button" className="lv-x" aria-label="Voltar para o menu Novo" title="Voltar" onClick={back}><IcoBack /></button>
        </div>
        <div className="lv-info">
          <h2 id="add-h" className="add-h">Novo link</h2>
          {!building && (
            <form className="add-f" onSubmit={e => { e.preventDefault(); go(raw); }}>
              <span className="inw"><input ref={input} id="add-raw" type="url" inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="go"
                value={raw} placeholder="Cole o link aqui" aria-label="Link para salvar" aria-invalid={!!err || undefined} aria-describedby="add-hint"
                onChange={e => { setRaw(e.target.value); setErr(''); }}
                onPaste={e => { const t = e.clipboardData.getData('text'); if (containsLink(t)) { e.preventDefault(); go(t); } }} /></span>
              <button type="submit" className="btn primary" disabled={!raw.trim()}>Salvar</button>
            </form>
          )}
          {!building && <p id="add-hint" className={'add-hint' + (err ? ' err' : '')} role={err ? 'alert' : undefined}>{err || (isTouch() ? 'Toque no campo e escolha Colar. Qualquer site, post ou vídeo.' : 'Aperte ' + PASTE_KEY + ' no campo. Qualquer site, post ou vídeo.')}</p>}
          <Building inline />
        </div>
      </div>
    </div>
  );
}
