import { get } from '../store';
import { flushItems } from '../actions';

declare const __APP_VERSION__: string;
const MINE = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '';
const EVERY_MS = 30_000;

let last = 0, busy = false;

/** Está no meio de algo? Item aberto, menu, confirmação de link ou um campo em foco. Nesses casos não recarrega. */
function inTheMiddle(): boolean {
  const s = get();
  const el = document.activeElement as HTMLElement | null;
  const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
  return !!s.modal || !!s.building || s.newMenu || s.sel.length > 0 || typing;
}

/** Confere se saiu versão nova. Se saiu e a pessoa não está no meio de nada, grava o pendente e recarrega. */
async function check() {
  if (busy || !MINE || Date.now() - last < EVERY_MS) return;
  busy = true; last = Date.now();
  try {
    const r = await fetch('/version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const { v } = await r.json() as { v?: string };
    if (!v || v === MINE || inTheMiddle()) return;
    flushItems();
    setTimeout(() => location.reload(), 150);
  } catch { /* sem rede: tenta na próxima volta */ } finally { busy = false; }
}

/**
 * Atualização forçada, no modelo das lojas de app. O celular congela o app em vez de fechar, então ele pode
 * ficar dias com o código velho na memória. Toda vez que o app volta para a tela, confere a versão.
 */
export function watchUpdates() {
  if (!import.meta.env.PROD) return;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void check(); });
  window.addEventListener('pageshow', e => { if ((e as PageTransitionEvent).persisted) void check(); });
}
