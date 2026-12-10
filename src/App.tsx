import { useEffect } from 'react';
import { useStore } from './store';
import { useGlobalEvents } from './hooks/useGlobalEvents';
import { Brand, LoadError, Toast } from './components/Bits';
import { Header } from './components/Header';
import { SubBar } from './components/Toolbar';
import { TagHits, TagsGrid } from './components/TagsGrid';
import { useVisible } from './hooks/useVisible';
import { useSearching } from './hooks/useSearching';
import { filterCount } from './lib/filters';
import { Shelf } from './components/Shelf';
import { LinkList } from './components/LinkList';
import { Settings } from './components/Settings';
import { SelectionBar } from './components/SelectionBar';
import { Login } from './components/Login';
import { ModalHost } from './dialogs/Dialogs';

/** O CSS usa classes no <body> para abrir espaço para a barra de seleção e travar a rolagem. */
function useBodyClasses() {
  const view = useStore(s => s.view), hasSel = useStore(s => s.sel.length > 0), sheet = useStore(s => s.profileOpen);
  useEffect(() => {
    const c = document.body.classList;
    c.toggle('v-arch', view === 'archived');
    c.toggle('v-set', view === 'settings');
    c.toggle('has-bar', hasSel);
    c.toggle('locked', sheet && window.matchMedia('(hover: none)').matches);
    c.toggle('v-tags', view === 'tags');
  }, [view, hasSel, sheet]);
}

function Content({ settings }: { settings: boolean }) {
  const view = useStore(s => s.view), n = useVisible().length, searching = useSearching();
  // A faixa Para agora só aparece no Tudo sem filtro: com filtro, a pessoa já está procurando algo específico.
  const filtered = useStore(s => filterCount({ q: s.q, plats: s.plats, kinds: s.kinds, fp: s.fp, from: s.from, to: s.to }, s.view) > 0);
  return (
    <section aria-labelledby="view-title">
      <SubBar count={n} />
      {settings ? <Settings /> : searching ? <><TagHits /><LinkList /></> : view === 'tags' ? <TagsGrid /> : <>{view === 'all' && !filtered && <Shelf />}<LinkList /></>}
    </section>
  );
}

export function App() {
  const phase = useStore(s => s.phase);
  const settings = useStore(s => s.view === 'settings' && s.loaded);
  useGlobalEvents();
  useBodyClasses();
  if (phase === 'login') return <Login />;
  return (
    <>
      <Brand />
      <Header />
      <main className="main">
        <LoadError />
        <Content settings={settings} />
      </main>
      <ModalHost />
      <SelectionBar />
      <Toast />
    </>
  );
}
