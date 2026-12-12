import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useStore, type Theme } from '../store';
import { exportData, importData, openModal, refreshPreviews, restoreFolder, setAi, setProfileName, setTheme, signOut, summarizeExisting } from '../actions';
import { CFG } from '../config';
import { hasTag } from '../lib/tags';
import { byName, colorOf } from '../lib/folders';
import { plural } from '../lib/text';
import { useCounts, useSortedFolders } from '../hooks/useVisible';

const THEMES: [Theme, string][] = [['light', 'Claro'], ['dark', 'Escuro'], ['system', 'Sistema']];
const blurOnEnter = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') e.currentTarget.blur(); };

/** Campo de texto que só grava ao sair dele (ou Enter). Se a gravação for recusada, volta ao valor salvo. */
function CommitInput({ value, onCommit, ...rest }: { value: string; onCommit: (v: string) => boolean | void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [v, setV] = useState(value);
  useEffect(() => { setV(value); }, [value]);
  return (
    <input type="text" {...rest} value={v} onChange={e => setV(e.target.value)} onKeyDown={blurOnEnter}
      onBlur={() => { if (v.trim() === value) { setV(value); return; } if (onCommit(v) === false) setV(value); }} />
  );
}


export function Settings() {
  const profile = useStore(s => s.profile), theme = useStore(s => s.theme), ai = useStore(s => s.ai), mode = useStore(s => s.mode);
  const nLinks = useStore(s => s.links.length), nFolders = useStore(s => s.folders.length), refreshing = useStore(s => s.refreshing), summarizingAll = useStore(s => s.summarizingAll), aiProgress = useStore(s => s.aiProgress);
  const folders = useSortedFolders(), counts = useCounts();
  const arq = useStore(s => s.foldersArq), allLinks = useStore(s => s.links);
  const arqCount = (id: string) => allLinks.filter(l => hasTag(l, id) && l.arquivadoEm).length;
  const file = useRef<HTMLInputElement>(null);
  const part = useStore(s => s.settingsPart);


  return (
    <div className="settings" id="list" style={{ marginTop: 14 }}>
      {part === 'conta' && <section className="sblock" aria-labelledby="s-perfil">
        <h2 id="s-perfil">Perfil</h2>
        <label className="f">Nome<span className="inw"><CommitInput id="pf-nome" maxLength={60} autoComplete="name" placeholder="Como você quer ser chamado" value={profile.nome} onCommit={v => { void setProfileName(v); }} /></span></label>
        {profile.email && <div className="f">E-mail<p className="sval">{profile.email}</p></div>}
        <div className="f" role="group" aria-labelledby="s-tema">
          <span id="s-tema">Tema</span>
          <div className="seg txt">{THEMES.map(([k, label]) => <button key={k} type="button" aria-pressed={theme === k} onClick={() => setTheme(k)}>{label}</button>)}</div>
        </div>
        <div className="srow">
          <div className="st"><b>Ordem automática</b><span>{ai ? 'Ligada. A IA lê o título e a descrição de cada link novo, resume o conteúdo quando dá, identifica o que ele é (loja, artigo, receita...) e o tema, e organiza em tags sozinha.' : 'Desligada. Você organiza tudo à mão, e nada sai do app além do endereço, que já é lido para montar o preview.'}</span></div>
          <div className="seg txt" role="group" aria-label="Ordem automática">{([[true, 'Ligada'], [false, 'Desligada']] as const).map(([v, label]) => <button key={label} type="button" aria-pressed={ai === v} onClick={() => setAi(v)}>{label}</button>)}</div>
        </div>
        {ai && CFG.summarizeApi && (
          <div className="srow">
            <div className="st"><b>Organizar links que já existem</b><span>Resume, identifica o tipo e o tema e organiza em tags os links não arquivados que ainda não passaram pela IA. Até 60 por vez, num ritmo de 5 por minuto por causa do plano grátis da IA. Deixe esta aba aberta.</span></div>
            <button type="button" className="btn" disabled={summarizingAll} onClick={() => void summarizeExisting()}>{summarizingAll ? 'Organizando ' + aiProgress.done + ' de ' + aiProgress.total : 'Organizar agora'}</button>
          </div>
        )}
        {mode === 'cloud' && (
          <div className="srow">
            <div className="st"><b>Senha</b><span>Para entrar com e-mail e senha. Se você entrava só por link no e-mail, defina uma aqui.</span></div>
            <button type="button" className="btn" onClick={() => openModal({ kind: 'password' })}>Definir senha</button>
          </div>
        )}
        {mode === 'cloud' && (
          <div className="srow">
            <div className="st"><b>Sair</b><span>Encerra a sessão neste aparelho. Seus links continuam na conta.</span></div>
            <button type="button" className="btn" onClick={signOut}>Sair da conta</button>
          </div>
        )}
      </section>}

      {part === 'tags' && <>
      <section className="sblock" aria-labelledby="s-pastas">
        <div className="shead"><h2 id="s-pastas">Tags</h2><button type="button" className="btn sm" onClick={() => openModal({ kind: 'new', then: { type: 'stay' }, fresh: true })}>Nova tag</button></div>
        {!folders.length
          ? <p className="snote">Nenhuma tag ainda. Crie a primeira para organizar seus links.</p>
          : (
            <>
              <p className="snote">Toque numa tag para mudar o nome, a cor, arquivar ou excluir.</p>
              <ul className="tag-cloud">
                {byName(folders).map(f => (
                  <li key={f.id}>
                    <button type="button" className="chip tag-edit" aria-label={'Editar tag ' + f.nome + ', ' + plural(counts.by.get(f.id) || 0, '1 link', 'links')} onClick={() => openModal({ kind: 'edit', id: f.id })}>
                      <span className="tc-sw" style={{ background: `var(--tag${colorOf(f)}-bg)` }} aria-hidden="true" />{f.nome}<span className="tc-n">{counts.by.get(f.id) || 0}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
      </section>

      {!!arq.length && (
        <section className="sblock" aria-labelledby="s-arq">
          <h2 id="s-arq">Tags arquivadas</h2>
          <p className="snote">Ficam fora do menu. Ao restaurar, voltam os links que foram arquivados junto com a tag.</p>
          <ul className="flist">
            {arq.map(f => (
              <li key={f.id} className="frow arq">
                <span className="sw-btn" style={{ background: `var(--tag${colorOf(f)}-bg)` }} aria-hidden="true" />
                <span className="fname-ro">{f.nome}</span>
                <span className="fct">{plural(arqCount(f.id), '1 link arquivado', 'links arquivados')}</span>
                <span className="fa"><button type="button" className="btn sm" onClick={() => void restoreFolder(f.id)}>Restaurar</button></span>
              </li>
            ))}
          </ul>
        </section>
      )}

      </>}

      {part === 'dados' && <section className="sblock" aria-labelledby="s-dados">
        <h2 id="s-dados">Dados</h2>
        <p className="snote">{mode === 'cloud' ? 'Seus links ficam salvos na sua conta e sincronizam entre os seus aparelhos.' : 'Modo local: seus links ficam só neste navegador.'}</p>
        <div className="srow">
          <div className="st"><b>Exportar</b><span>Baixa um arquivo com {plural(nLinks, '1 link', 'links')} e {plural(nFolders, '1 tag', 'tags')}, incluindo os arquivados.</span></div>
          <button type="button" className="btn" disabled={!nLinks && !nFolders} onClick={exportData}>Exportar arquivo</button>
        </div>
        <div className="srow">
          <div className="st"><b>Importar</b><span>Lê um arquivo exportado pelo disorder. Soma ao que já existe, sem duplicar links e sem apagar nada.</span></div>
          <button type="button" className="btn" onClick={() => { if (file.current) { file.current.value = ''; file.current.click(); } }}>Importar arquivo</button>
          <input type="file" ref={file} accept="application/json,.json" hidden onChange={e => void importData(e.target.files?.[0])} />
        </div>
        {CFG.previewApi && (
          <div className="srow">
            <div className="st"><b>Atualizar previews</b><span>Busca de novo o título e a imagem de todos os links não arquivados.</span></div>
            <button type="button" className="btn" disabled={refreshing} onClick={() => void refreshPreviews(false)}>{refreshing ? 'Atualizando' : 'Atualizar previews'}</button>
          </div>
        )}
      </section>}
    </div>
  );
}
