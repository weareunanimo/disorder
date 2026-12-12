import type { FocusEvent } from 'react';

/**
 * Campo tocado no celular: depois que o teclado abre, rola a janela para o campo ficar no meio da área visível.
 * Sem isso o iPhone empurra a tela do jeito dele e a pessoa perde de vista onde está o cursor.
 */
export function revealOnFocus(e: FocusEvent<HTMLElement>) {
  const el = e.currentTarget;
  if (!window.matchMedia('(hover: none)').matches) return;
  const go = () => el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  setTimeout(go, 320);
  // O teclado às vezes termina de abrir depois: confere de novo quando a área visível muda.
  const vv = window.visualViewport;
  if (vv) { const once = () => { vv.removeEventListener('resize', once); go(); }; vv.addEventListener('resize', once); setTimeout(() => vv.removeEventListener('resize', once), 900); }
}
