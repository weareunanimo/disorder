import { useEffect, useLayoutEffect, useRef } from 'react';
import { useStore } from './store';
import { useGlobalEvents } from './hooks/useGlobalEvents';
import { Brand, LoadError, Toast } from './components/Bits';
import { Dock, Header, SearchRow } from './components/Header';
import { SubBar } from './components/Toolbar';
import { TagHits, TagsGrid } from './components/TagsGrid';
import { useVisible } from './hooks/useVisible';
import { useSearching } from './hooks/useSearching';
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

/** Ao trocar de tela, começa no topo. Repete no quadro seguinte porque no iPhone a rolagem por inércia pode ganhar da primeira. */
function useScrollTopOnView() {
  const view = useStore(s => s.view), first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    if (useStore.getState().flash) return;   // abrir um link específico rola até ele
    const top = () => window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    top();
    const r1 = requestAnimationFrame(() => { top(); r2 = requestAnimationFrame(top); });
    let r2 = 0;
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
  }, [view]);
}

function Content({ settings }: { settings: boolean }) {
  const view = useStore(s => s.view), n = useVisible().length, searching = useSearching();
  const loading = useStore(s => !s.loaded && !s.loadError);
  if (loading && !settings) return (
    <section aria-labelledby="view-title">
      <h1 className="sr" id="view-title">Carregando</h1>
      <div className="subbar skel" aria-hidden="true">
        <div className="sb-l"><i className="sk-b sk-tabs" /></div>
        <div className="sb-r"><i className="sk-b sk-sort" /><i className="sk-b sk-seg" /></div>
      </div>
      <div className="searchrow skel" aria-hidden="true"><i className="sk-b sk-omni" /></div>
      <LinkList />
    </section>
  );
  return (
    <section aria-labelledby="view-title">
      <SubBar count={n} />
      {!settings && <SearchRow />}
      {settings ? <Settings /> : searching ? <><TagHits /><LinkList /></> : view === 'tags' ? <TagsGrid /> : <LinkList />}
    </section>
  );
}

export function App() {
  const phase = useStore(s => s.phase);
  const settings = useStore(s => s.view === 'settings' && s.loaded);
  useGlobalEvents();
  useBodyClasses();
  useScrollTopOnView();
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
      <Dock />
      <Toast />
    </>
  );
}
