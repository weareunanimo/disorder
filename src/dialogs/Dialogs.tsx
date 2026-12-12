import { byName, colorOf, SW_NAMES } from '../lib/folders';
import { useEffect, useRef, useState } from 'react';
import { get, set, useStore, type ModalState, type Then } from '../store';
import { useKeyboardInset } from '../hooks/useKeyboard';
import { IcoArchive, IcoBack, IcoRestore, IcoTrash } from '../components/icons';
import { archiveFolder, backToNew, setFolderColor, cancelModal, closeModal, deleteFolder, folderById, openModal, purge, save, setArchived, submitFolder, toast, deleteLink, deleteSelected } from '../actions';
import type { Link } from '../types';
import { isArch } from '../lib/filters';
import { PLAT, autoTitle, fmtDate, fmtDuration, shortUrl, tidyTyping } from '../lib/platforms';
import { CFG } from '../config';
import { useSortedFolders } from '../hooks/useVisible';
import { Preview } from '../components/LinkList';
import { Modal } from './Modal';
import { PasswordField } from '../components/Login';
import { setPassword } from '../data/supabase';
import { Guide } from './Guide';
import { AddLink } from './AddLink';
import { LinkView } from './LinkView';
import { TagPicker } from '../components/TagPicker';
import { tagsOf, hasTag } from '../lib/tags';

function LinkDialog({ link: l }: { link: Link }) {
  const folders = byName(useSortedFolders());
  const d = get().draft?.id === l.id ? get().draft : null;
  const [titulo, setTitulo] = useState(d ? d.titulo : l.titulo || ''), [nota, setNota] = useState(d ? d.nota : l.nota || '');
  const [tags, setPastas] = useState<string[]>(d ? d.tags : tagsOf(l));
  const p = PLAT[l.plataforma] || PLAT.web, arch = isArch(l);
  const facts = [l.publicadoEm ? 'Publicado em ' + fmtDate(l.publicadoEm) : '', l.duracao ? fmtDuration(l.duracao) : ''].filter(Boolean);
  const unreadable = !!CFG.previewApi && l.enriquecido && !l.tituloAuto && !l.thumb;

  const submit = () => {
    const novas = arch ? tagsOf(l) : tags, antes = tagsOf(l);
    set({ draft: null }); closeModal();
    void save('links', { ...l, titulo: titulo.trim(), nota: nota.trim(), pastaIds: novas });
    if (novas.length === antes.length && novas.every(t => antes.includes(t))) { toast('Alterações salvas.'); return; }
    toast('Tags atualizadas.', 'Desfazer', () => {
      const cur = get().links.find(x => x.id === l.id);
      if (cur) void save('links', { ...cur, pastaIds: antes });
    });
  };
  const archive = (on: boolean) => { set({ draft: null }); closeModal(); setArchived([l], on); };

  return (
    <Modal labelledBy="mt" onClose={cancelModal}>
      <div className="lm-head">
        <Preview link={l} cls="sm" />
        <div className="lm-t">
          <h2 id="mt">Editar link</h2>
          <a className="lm-url" href={l.url} target="_blank" rel="noopener noreferrer">{p.label} · {shortUrl(l.url)}</a>
          {facts.length > 0 && <span className="lm-meta">{facts.join(' · ')}</span>}
        </div>
      </div>
      {unreadable && <p className="hint">Este {l.plataforma === 'web' ? 'site' : 'link'} não deixou ler o título e a imagem. O link foi salvo assim mesmo, e você pode escrever o título abaixo.</p>}
      <form className="mform" noValidate onSubmit={e => { e.preventDefault(); submit(); }}>
        <label className="f">Título<span className="inw"><input type="text" name="titulo" maxLength={140} autoComplete="off" placeholder={l.tituloIA || l.tituloAuto || autoTitle(l)} value={titulo} onChange={e => setTitulo(tidyTyping(e.target.value))} /></span></label>
        {!arch && (
          <TagPicker id="lt-tags" label="Tags" folders={folders} value={tags} onChange={setPastas} onNew={() => {
            set({ draft: { id: l.id, titulo, nota, tags } });
            openModal({ kind: 'new', then: { type: 'edit-pasta', linkId: l.id } });
          }} />
        )}
        <label className="f">Nota<span className="inw"><textarea name="nota" rows={3} maxLength={600} placeholder="Por que você guardou este link?" value={nota} onChange={e => setNota(e.target.value)} /></span></label>
        <div className="row mfoot">
          {arch
            ? <><button type="button" className="btn outline icon danger" aria-label="Excluir de vez" title="Excluir de vez" onClick={() => { set({ draft: null, modal: { kind: 'purge', ids: [l.id] } }); }}><IcoTrash /></button><button type="button" className="btn outline icon" aria-label="Restaurar" title="Restaurar" onClick={() => archive(false)}><IcoRestore /></button></>
            : <button type="button" className="btn outline icon" aria-label="Arquivar" title="Arquivar" onClick={() => archive(true)}><IcoArchive /></button>}
          <span className="sp" />
          <button type="button" className="btn outline" onClick={cancelModal}>Cancelar</button>
          <button type="submit" className="btn primary">Salvar</button>
        </div>
      </form>
    </Modal>
  );
}

function FolderDialog({ m }: { m: Extract<ModalState, { kind: 'new' | 'edit' }> }) {
  const f = m.kind === 'edit' ? folderById(m.id) : null;
  const [nome, setNome] = useState(f ? f.nome : ''), [err, setErr] = useState('');
  const submit = () => {
    const r = submitFolder(nome, f ? f.id : null, m.kind === 'new' ? m.then : undefined);
    if (!r.ok) { setErr(r.error); document.getElementById('folder-nome')?.focus(); }
  };
  return (
    <Modal labelledBy="mt" onClose={cancelModal}>
      <h2 id="mt">{f ? 'Editar tag' : 'Nova tag'}</h2>
      <form noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }} onSubmit={e => { e.preventDefault(); submit(); }}>
        <label className="f">Nome<span className="inw"><input type="text" id="folder-nome" name="nome" maxLength={40} autoComplete="off" placeholder="Por exemplo, Receitas" value={nome} onChange={e => setNome(e.target.value)} /></span></label>
        <p className="ferr" role="alert">{err}</p>
        {f && <TagColor f={f} />}
        <div className="row tag-foot">
          {f && <>
            <button type="button" className="btn outline icon" aria-label="Arquivar tag" title="Arquivar tag" onClick={() => openModal({ kind: 'archive-folder', id: f.id })}><IcoArchive /></button>
            <button type="button" className="btn outline icon danger" style={{ marginRight: 'auto' }} aria-label="Excluir tag" title="Excluir tag" onClick={() => openModal({ kind: 'confirm', id: f.id })}><IcoTrash /></button>
          </>}
          <button type="button" className="btn outline" onClick={cancelModal}>Cancelar</button>
          <button type="submit" className="btn primary">{f ? 'Salvar' : 'Criar tag'}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Cor da tag no diálogo de editar: troca na hora. */
function TagColor({ f }: { f: { id: string; cor?: number } }) {
  const live = useStore(s => s.folders.find(x => x.id === f.id));
  const c = live ? colorOf(live) : 0;
  return (
    <div className="f">
      <span id="tc-l">Cor</span>
      <div className="pal tag-pal" role="radiogroup" aria-labelledby="tc-l">
        {SW_NAMES.map((name, k) => (
          <button key={k} type="button" className="sw-btn" role="radio" aria-checked={k === c} style={{ background: `var(--tag${k}-bg)` }} aria-label={name} title={name} onClick={() => setFolderColor(f.id, k)} />
        ))}
      </div>
    </div>
  );
}

/** Nova tag pelo menu Novo: tela cheia como Novo link, Nota e Lista, com Voltar e Salvar no topo. */
function NewTagScreen({ then }: { then?: Then }) {
  // Vindo de Ajustes, Voltar só fecha; vindo do menu Novo, volta para ele.
  const back = useStore(s => s.view) === 'settings' ? closeModal : backToNew;
  const [nome, setNome] = useState(''), [err, setErr] = useState('');
  const root = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  useKeyboardInset(root);
  useEffect(() => {
    document.body.classList.add('locked');
    input.current?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); back(); } };
    document.addEventListener('keydown', esc, true);
    return () => { document.body.classList.remove('locked'); document.removeEventListener('keydown', esc, true); };
  }, []);
  const submit = () => { const r = submitFolder(nome, null, then); if (!r.ok) { setErr(r.error); input.current?.focus(); } };
  return (
    <div className="overlay lv-ov" onMouseDown={e => { if (e.target === e.currentTarget) closeModal(); }}>
      <form ref={root as unknown as React.RefObject<HTMLFormElement>} className="lv note add" role="dialog" aria-modal="true" aria-labelledby="nt-h" noValidate onSubmit={e => { e.preventDefault(); submit(); }}>
        <div className="lv-top">
          <button type="button" className="lv-x" aria-label="Voltar" title="Voltar" onClick={back}><IcoBack /></button>
          <button type="submit" className="btn primary sm lv-done" disabled={!nome.trim()}>Salvar</button>
        </div>
        <div className="lv-info">
          <h2 id="nt-h" className="add-h">Nova tag</h2>
          <label className="f">Nome<span className="inw"><input ref={input} type="text" id="folder-nome" maxLength={40} autoComplete="off" enterKeyHint="done" placeholder="Por exemplo, Receitas" value={nome} aria-invalid={!!err || undefined} onChange={e => { setNome(e.target.value); setErr(''); }} /></span></label>
          <p className={'add-hint' + (err ? ' err' : '')} role={err ? 'alert' : undefined}>{err || 'Para juntar links e notas de um assunto.'}</p>
        </div>
      </form>
    </div>
  );
}

function ArchiveFolder({ id }: { id: string }) {
  const f = folderById(id), n = useStore(s => s.links.filter(l => hasTag(l, id) && !l.arquivadoEm).length);
  return (
    <Modal labelledBy="mt" onClose={cancelModal}>
      <h2 id="mt">Arquivar a tag {f ? f.nome : ''}?</h2>
      <p>{n ? 'Ela tem ' + (n === 1 ? '1 link' : n + ' links') + '. O que fazer com ' + (n === 1 ? 'ele' : 'eles') + '?' : 'A tag está vazia. Você pode restaurar em Ajustes.'}</p>
      <div className="choices">
        <button type="button" className="btn primary" onClick={() => void archiveFolder(id, true)}>Arquivar tag e links<span>{n ? (n === 1 ? 'O link vai para Arquivados, mesmo que tenha outras tags.' : 'Os links vão para Arquivados, mesmo que tenham outras tags.') + ' Voltam juntos se você restaurar a tag.' : 'Guarda a tag fora do menu.'}</span></button>
        {n > 0 && <button type="button" className="btn" onClick={() => void archiveFolder(id, false)}>Arquivar só a tag<span>{n === 1 ? 'O link continua visível, só perde essa tag.' : 'Os links continuam visíveis, só perdem essa tag.'}</span></button>}
        <button type="button" className="btn outline" onClick={cancelModal}>Cancelar</button>
      </div>
    </Modal>
  );
}

function ConfirmFolder({ id }: { id: string }) {
  const f = folderById(id), n = useStore(s => s.links.filter(l => hasTag(l, id)).length);
  return (
    <Modal labelledBy="mt" onClose={cancelModal}>
      <h2 id="mt">Excluir a tag {f ? f.nome : ''}?</h2>
      <p>{n ? (n === 1 ? 'O link dela continua' : 'Os ' + n + ' links dela continuam') + ' continuam salvos, só perdem essa tag. Nenhum link é apagado.' : 'A tag está vazia.'}</p>
      <div className="row"><button className="btn outline" onClick={cancelModal}>Cancelar</button><button className="btn destructive" onClick={() => void deleteFolder(id)}>Excluir tag</button></div>
    </Modal>
  );
}

/** Confirma antes de excluir (cartão, janela do item ou seleção). Depois, o aviso ainda traz Desfazer. */
function ConfirmDelete({ ids, then, back }: { ids: string[]; then?: string; back?: string }) {
  const all = useStore(s => s.links);
  const links = all.filter(l => ids.includes(l.id));
  const n = links.length, notes = links.filter(l => !l.url).length;
  const what = n === 1 ? (notes ? 'esta nota' : 'este link') : n + (notes === n ? ' notas' : notes ? ' itens' : ' links');
  const go = () => {
    if (n === 1) deleteLink(ids[0]); else deleteSelected();
    if (then) openModal({ kind: 'view', id: then }); else closeModal();
  };
  // Cancelar volta para a janela do item, se veio dela.
  const cancel = () => (back ? openModal({ kind: 'view', id: back }) : cancelModal());
  return (
    <Modal labelledBy="mt" onClose={cancel}>
      <h2 id="mt">{'Excluir ' + what + '?'}</h2>
      <p>{n === 1 ? 'Some do disorder. Se quiser só tirar da frente, arquive.' : 'Somem do disorder. Se quiser só tirar da frente, arquive.'} Logo depois de excluir dá para desfazer.</p>
      <div className="row"><button className="btn outline" onClick={cancel} autoFocus>Cancelar</button><button className="btn destructive" onClick={go}>Excluir</button></div>
    </Modal>
  );
}

function Purge({ ids }: { ids: string[] }) {
  const n = ids.length;
  return (
    <Modal labelledBy="mt" onClose={cancelModal}>
      <h2 id="mt">{n === 1 ? 'Excluir este link de vez?' : 'Excluir ' + n + ' links de vez?'}</h2>
      <p>Eles somem do disorder e não dá para desfazer. Se quiser só tirar da frente, deixe arquivado.</p>
      <div className="row"><button className="btn outline" onClick={cancelModal}>Cancelar</button><button className="btn destructive" onClick={() => purge(ids)}>Excluir de vez</button></div>
    </Modal>
  );
}

/** Definir ou trocar a senha. Também abre sozinho quando a pessoa chega pelo link de esqueci a senha. */
function PasswordDialog({ recovery }: { recovery?: boolean }) {
  const [pw, setPw] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const submit = async () => {
    if (pw.length < 8) { setErr('A senha precisa de pelo menos 8 caracteres.'); return; }
    setBusy(true); setErr('');
    const r = await setPassword(pw);
    setBusy(false);
    if (!r.ok) { setErr(r.msg); return; }
    closeModal(); toast('Senha salva. Use e-mail e senha para entrar nos outros aparelhos.');
  };
  return (
    <Modal labelledBy="mt" onClose={cancelModal}>
      <h2 id="mt">{recovery ? 'Crie a senha nova' : 'Senha'}</h2>
      <p>{recovery ? 'Você entrou pelo link do e-mail. Escolha a senha que vai usar daqui em diante.' : 'Defina ou troque a senha que você usa para entrar com e-mail.'}</p>
      <form onSubmit={e => { e.preventDefault(); void submit(); }} noValidate>
        <PasswordField id="pw-new" label="Senha nova" value={pw} onChange={v => { setPw(v); setErr(''); }} autoComplete="new-password" err={!!err} hint="Pelo menos 8 caracteres." />
        {err && <p className="msg err" role="alert">{err}</p>}
        <div className="row"><button type="button" className="btn outline" onClick={cancelModal}>{recovery ? 'Depois' : 'Cancelar'}</button><button type="submit" className="btn primary" disabled={busy}>{busy ? 'Salvando' : 'Salvar senha'}</button></div>
      </form>
    </Modal>
  );
}

export function ModalHost() {
  const m = useStore(s => s.modal);
  const link = useStore(s => (m?.kind === 'link' ? s.links.find(x => x.id === m.id) : undefined));
  if (!m) return null;
  if (m.kind === 'link') return link ? <LinkDialog key={m.id} link={link} /> : null;
  if (m.kind === 'add') return <AddLink />;
  if (m.kind === 'view') return <LinkView key={m.id} id={m.id} fresh={m.fresh} />;
  if (m.kind === 'purge') return <Purge ids={m.ids} />;
  if (m.kind === 'delete') return <ConfirmDelete ids={m.ids} then={m.then} back={m.back} />;
  if (m.kind === 'password') return <PasswordDialog recovery={m.recovery} />;
  if (m.kind === 'confirm') return <ConfirmFolder id={m.id} />;
  if (m.kind === 'archive-folder') return <ArchiveFolder id={m.id} />;
  if (m.kind === 'guide') return <Guide part={m.part} />;
  if (m.kind === 'new' && m.fresh) return <NewTagScreen then={m.then} />;
  return <FolderDialog key={m.kind} m={m} />;
}
