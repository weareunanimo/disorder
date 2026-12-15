import { create } from 'zustand';
import { loadSetup, type Setup } from './lib/setup';
import type { Folder, Link, View } from './types';
import type { Backend } from './data/backend';
import { EMPTY_FILTERS, type FilterState } from './lib/filters';
import { isSort, type Sort } from './lib/sort';

/** Ordem inicial. Mais relevantes virou o padrão: quem estava no antigo padrão (Mais recentes) passa para ele uma vez. */
function startSort(): Sort {
  const saved = read('disorder.sort');
  try {
    if (!localStorage.getItem('disorder.sort.rel1')) { localStorage.setItem('disorder.sort.rel1', '1'); if (!saved || saved === 'new') return 'rel'; }
  } catch { /* sem armazenamento */ }
  return isSort(saved) ? (saved as Sort) : 'rel';
}

export type Then =
  | { type: 'stay' }
  | { type: 'dest' }
  | { type: 'edit-pasta'; linkId: string }
  | { type: 'move-many' }
  | { type: 'tag-link'; linkId: string };

export type ModalState =
  | { kind: 'link'; id: string }
  | { kind: 'view'; id: string; fresh?: 'note' | 'list' }
  | { kind: 'add' }
  | { kind: 'new'; then?: Then; fresh?: boolean }
  | { kind: 'edit'; id: string }
  | { kind: 'confirm'; id: string }
  | { kind: 'archive-folder'; id: string }
  | { kind: 'purge'; ids: string[] }
  /** Confirmar exclusão. then: item que abre em seguida (veio da janela do item). */
  | { kind: 'delete'; ids: string[]; then?: string; back?: string }
  | { kind: 'password'; recovery?: boolean }
  | { kind: 'guide'; part?: 'app' | 'share' };

export interface Draft { id: string; titulo: string; nota: string; tags: string[] }
export interface ToastState { id: number; text: string; label?: string; fn?: () => void }
export type Theme = 'light' | 'dark' | 'system';

/** Grade (cartões com texto), Lista (só em telas largas) e Galeria (imagem de ponta a ponta, densa). */
export type Layout = 'cards' | 'list' | 'gallery';

export interface State extends FilterState {
  phase: 'boot' | 'login' | 'ready';
  mode: 'local' | 'cloud';
  loaded: boolean;
  loadError: boolean;
  folders: Folder[];
  /** Tags arquivadas. Ficam fora do menu e das listas, e voltam em Ajustes. */
  foldersArq: Folder[];
  links: Link[];

  view: View;
  prevView: View | null;
  /** Última aba escolhida no seletor Tudo | Tags. O logo leva de volta para ela. */
  homeTab: 'all' | 'tags';
  filtersOpen: boolean;
  layout: Layout;
  /** Qual parte de Ajustes está aberta: cada item do perfil abre só a sua. */
  settingsPart: 'conta' | 'tags' | 'dados';
  /** Tags escolhidas no diálogo de salvar. */
  dest: string[];
  pal: string | null;

  sel: string[];
  anchor: string | null;
  menu: boolean;
  flash: string | null;

  modal: ModalState | null;
  /** Passos para deixar o disorder 100% (app instalado, salvar pelo Compartilhar). */
  setup: Setup;
  /** O navegador ofereceu instalar (Chrome no Android e no computador). */
  canInstall: boolean;
  draft: Draft | null;
  clip: { url: string; key: string } | null;
  toast: ToastState | null;
  refreshing: boolean;
  summarizingAll: boolean;
  /** Andamento do resumo em lote: quantos já foram e quantos são. */
  aiProgress: { done: number; total: number };
  /** Links novos cujo preview ainda está sendo lido. */
  loading: string[];

  profile: { nome: string; email: string };
  theme: Theme;
  /** Resumo por IA ligado neste aparelho. Desligado por padrão: liga em Configurações. */
  ai: boolean;
  /** Cartão com a gaveta de ações aberta (arrastado para a esquerda). */
  swipeId: string | null;
  /** Cartão com o menu de três pontos aberto. */
  cardMenu: string | null;
  /** O menu abriu direto na lista de tags. */
  cardMenuTags: boolean;
  /** Links que a IA está lendo agora. */
  aiBusy: string[];
  /** Último link colado na omni-bar, para mostrar os passos da montagem. */
  building: string | null;
  /** Links colados esperando a confirmação de título e tags, em ordem. */
  buildQueue: string[];
  /** Menu de perfil aberto. */
  profileOpen: boolean;
  /** Menu do botão Novo aberto. */
  newMenu: boolean;
  /** Ordem da lista: data, nome ou origem. */
  sort: Sort;
}

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

export const useStore = create<State>(() => ({
  phase: 'boot',
  mode: 'local',
  loaded: false,
  loadError: false,
  folders: [],
  foldersArq: [],
  links: [],

  view: 'all',
  prevView: null,
  homeTab: (() => { try { return localStorage.getItem('disorder.tab') === 'tags' ? 'tags' : 'all'; } catch { return 'all'; } })(),
  filtersOpen: false,
  // Galeria é a visualização principal. Quem já escolheu outra continua com a sua.
  settingsPart: 'conta',
  layout: (['cards', 'list', 'gallery'] as const).find(v => v === read('brica.layout')) || 'gallery',
  dest: [],
  pal: null,

  sel: [],
  anchor: null,
  menu: false,
  flash: null,

  modal: null,
  setup: loadSetup(),
  canInstall: false,
  draft: null,
  clip: null,
  toast: null,
  refreshing: false,
  summarizingAll: false,
  aiProgress: { done: 0, total: 0 },
  loading: [],

  profile: { nome: read('disorder.nome') || '', email: '' },
  ai: read('disorder.ai') === '1',
  swipeId: null,
  cardMenu: null,
  cardMenuTags: false,
  aiBusy: [],
  building: null,
  buildQueue: [],
  profileOpen: false,
  newMenu: false,
  sort: startSort(),
  theme: (['light', 'dark', 'system'] as Theme[]).includes(read('disorder.theme') as Theme) ? (read('disorder.theme') as Theme) : 'light',

  ...EMPTY_FILTERS,
}));

export const get = useStore.getState;
export const set = useStore.setState;

let backendRef: Backend | null = null;
export const setBackend = (b: Backend) => { backendRef = b; };
export const backend = () => {
  if (!backendRef) throw new Error('backend ainda não iniciado');
  return backendRef;
};
