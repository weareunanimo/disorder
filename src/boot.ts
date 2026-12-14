import { backend, get, set, setBackend } from './store';
import { toast, applyTheme, busy, checkClipboard, enrichPending, fixView, capture, holdInstall, markSetup, mergeFresh, flushItems } from './actions';
import { linkIn } from './lib/setup';
import { localBackend, type Snapshot } from './data/backend';
import { normLink } from './lib/tags';
import { connect, getClient, onSignedIn, supabaseBackend, takeRecovery, whenRecovery } from './data/supabase';
import { watchUpdates } from './lib/update';

const SHARE = 'disorder.share';

/**
 * Link recebido de fora: o "compartilhar" do Android (?url=&text=&title=) ou o atalho do iPhone (#salvar=link).
 * Guarda e limpa o endereço, porque pode ser preciso entrar antes. Receber um link conta como passo feito.
 */
function takeShare() {
  try {
    const q = new URLSearchParams(location.search);
    // Atalho do iPhone: "salvar=" seguido do link, no fragmento (#salvar=) ou na busca (?salvar=), codificado ou não.
    const raw = safeDecode(location.hash + ' ' + location.search);
    // O que vem depois de "salvar=" pode ser só o link ou um texto com o link no meio (com espaços).
    const hit = /salvar(=|%3D)/i.test(raw);
    const salvar = hit ? raw.slice(raw.search(/salvar(=|%3D)/i)).replace(/^salvar(=|%3D)/i, '') : '';
    if (!hit && !q.has('url') && !q.has('text') && !q.has('title')) return;
    const url = linkIn(safeDecode(safeDecode(salvar)), q.get('url'), q.get('text'), q.get('title'));
    if (url) { localStorage.setItem(SHARE, JSON.stringify({ url, at: Date.now() })); markSetup('share'); }
    // O atalho abriu o app, mas sem link dentro: avisa, em vez de não acontecer nada.
    else localStorage.setItem(SHARE + '.miss', JSON.stringify({ at: Date.now(), got: safeDecode(salvar).slice(0, 120) }));
    history.replaceState(null, '', location.pathname);
  } catch { /* sem armazenamento */ }
}
const safeDecode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
function applyShare(): boolean {
  try {
    const raw = localStorage.getItem(SHARE);
    if (!raw) return false;
    localStorage.removeItem(SHARE);
    const s = JSON.parse(raw) as { url?: string; at?: number } | null;
    if (!s?.url || Date.now() - (s.at || 0) > 30 * 60 * 1000) return false;
    set({ view: 'all' });
    capture(s.url);
    return true;
  } catch { return false; }
}

export async function boot() {
  applyTheme(get().theme);
  takeShare();
  // Atalho do iPhone com o disorder já aberto: só o fragmento muda, a página não recarrega.
  window.addEventListener('hashchange', () => { takeShare(); if (get().loaded && !applyShare()) missNotice(); });
  window.addEventListener('beforeinstallprompt', holdInstall);
  window.addEventListener('appinstalled', () => markSetup('app'));
  watchUpdates();
  // Tocar fora de uma folha (no fundo escurecido) só fecha a folha. O gesto inteiro fica no fundo: nada que está
  // atrás recebe o toque, nem os seletores nativos, que abrem já no encostar do dedo.
  // Com uma folha aberta, tudo fora dela conta como fundo, inclusive o aviso que sobe para o topo (menos o Desfazer dele).
  const onBackdrop = (e: Event) => {
    const t = e.target as HTMLElement | null;
    if (!t?.closest || !document.querySelector('.cmenu-bd')) return false;
    return !t.closest('.sheet, .cmenu, .toast button');
  };
  document.addEventListener('pointerdown', e => { if (onBackdrop(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('mousedown', e => { if (onBackdrop(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('click', e => {
    if (!onBackdrop(e)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    // O painel de Confira e salve não fecha por toque fora, para não perder o link por engano.
    set({ newMenu: false, profileOpen: false, cardMenu: null, cardMenuTags: false });
  }, true);
  // Saiu do app ou fechou a aba no meio de uma edição: grava na hora, sem esperar a pausa de digitação.
  window.addEventListener('pagehide', flushItems);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushItems(); });
  if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('/sw.js').catch(() => { /* instalação é opcional */ });

  let first = true;
  const onData = (d: Snapshot, cached = false) => {
    // Leitura do servidor que chega atrasada não apaga o que acabou de ser gravado aqui (ex.: link vindo do atalho).
    const folders = mergeFresh('folders', d.folders), links = mergeFresh('links', d.links);
    set({ folders: folders.filter(f => !f.arquivadaEm), foldersArq: folders.filter(f => f.arquivadaEm), links: links.map(normLink), loaded: true, loadError: false });
    fixView();
    if (first && !cached) { first = false; if (!applyShare()) { missNotice(); void checkClipboard(); } enrichPending(); }
  };
  const onError = () => set({ loadError: true });
  /** Depois de carregar: avisa se o atalho chegou sem link. */
  const missNotice = () => {
    try {
      const m = JSON.parse(localStorage.getItem(SHARE + '.miss') || 'null') as { at?: number; got?: string } | null;
      localStorage.removeItem(SHARE + '.miss');
      if (!m?.at || Date.now() - m.at > 30 * 60 * 1000) return;
      // Mostra o que chegou: ajuda a acertar o atalho.
      toast(m.got?.trim() ? 'O atalho mandou "' + m.got.trim() + '", sem um link dentro. Confira a ação Abrir URLs.' : 'O atalho abriu o disorder, mas chegou vazio: falta a Entrada do Atalho depois de salvar= na ação Abrir URLs.');
    } catch { /* sem armazenamento */ }
  };


  try {
    const session = await connect();
    if (session === 'off') setBackend(localBackend());
    else if (!session) { set({ phase: 'login' }); onSignedIn(() => location.reload()); return; }
    else {
      const nome = session.user?.user_metadata?.nome;
      set({ profile: { email: session.user?.email || '', nome: typeof nome === 'string' ? nome : get().profile.nome } });
      setBackend(supabaseBackend(getClient()!, busy, session.user?.id || ''));
    }
    const b = backend();
    set({ mode: b.mode, phase: 'ready' });
    await b.start(onData, onError);
    // Chegou pelo link de esqueci a senha: pede a senha nova logo de cara.
    if (takeRecovery()) set({ modal: { kind: 'password', recovery: true } });
    whenRecovery(() => set({ modal: { kind: 'password', recovery: true } }));
  } catch { onError(); }
}
