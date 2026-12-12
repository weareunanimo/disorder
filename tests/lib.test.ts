import { describe, expect, it } from 'vitest';
import { autoTitle, clipTitle, fmtDuration, isParsed, kindOf, originOf, parseLink, summaryOf } from '../src/lib/platforms';
import { extrasOf } from '../src/data/previews';
import { EMPTY_FILTERS, datePreset, filterCount, visibleLinks, matchingTags } from '../src/lib/filters';
import { planImport } from '../src/lib/dataio';
import { planAutoFolders } from '../src/lib/auto';
import { sortLinks } from '../src/lib/sort';
import { normLink, tagsOf } from '../src/lib/tags';
import { fromShareText, storeOf } from '../src/lib/stores';
import type { Folder, Link } from '../src/types';

const link = (o: Partial<Link>): Link => ({ id: 'x', url: 'https://a.com', chave: 'k', plataforma: 'web', tipo: 'Link', autor: null, titulo: '', nota: '', pastaIds: [], criadoEm: 0, enriquecido: true, ...o });
const parsed = (u: string) => { const p = parseLink(u); if (!isParsed(p)) throw new Error('inválido: ' + u); return p; };

describe('parseLink', () => {
  it('reconhece o mesmo vídeo do YouTube em endereços diferentes', () => {
    const a = parsed('https://www.youtube.com/watch?v=abc123&utm_source=x&t=10'), b = parsed('youtu.be/abc123');
    expect(a.key).toBe('yt:abc123');
    expect(b.key).toBe(a.key);
    expect(a.url).toBe('https://www.youtube.com/watch?v=abc123');
  });
  it('identifica plataforma, tipo e autor', () => {
    expect(parsed('https://x.com/fulano/status/99')).toMatchObject({ plataforma: 'x', tipo: 'Post', autor: '@fulano', key: 'x:99' });
    expect(parsed('https://www.instagram.com/reel/XYZ/?igsh=1')).toMatchObject({ plataforma: 'instagram', tipo: 'Reel', key: 'ig:XYZ' });
    expect(parsed('https://www.tiktok.com/@ana/video/7')).toMatchObject({ plataforma: 'tiktok', tipo: 'Vídeo', autor: '@ana' });
    expect(parsed('https://www.threads.net/@ana/post/Q1')).toMatchObject({ plataforma: 'threads', tipo: 'Post' });
  });
  it('limpa rastreadores de sites comuns', () => {
    expect(parsed('https://site.com/a/?utm_medium=y&id=3#topo').url).toBe('https://site.com/a/?id=3');
  });
  it('recusa o que não é link', () => {
    expect(parseLink('')).toEqual({ error: 'vazio' });
    expect(parseLink('dois links aqui')).toEqual({ error: 'espaco' });
    expect(parseLink('semponto')).toEqual({ error: 'invalido' });
    expect(parseLink('ftp://a.com/x')).toEqual({ error: 'invalido' });
  });
});

describe('títulos', () => {
  it('gera um título quando não há outro', () => {
    expect(autoTitle(parsed('https://x.com/fulano/status/99'))).toBe('Post de @fulano');
    expect(autoTitle(parsed('https://site.com/a'))).toBe('site.com');
  });
  it('corta no limite sem quebrar palavra', () => {
    const t = clipTitle('palavra '.repeat(40).trim(), 60);
    expect(t.length).toBeLessThanOrEqual(60);
    expect(t.endsWith('…')).toBe(true);
    expect(clipTitle('curto', 60)).toBe('curto');
  });
});

describe('filtros', () => {
  const folders: Folder[] = [{ id: 'f1', nome: 'Receitas' }];
  const now = Date.now();
  const links = [
    link({ id: 'a', plataforma: 'youtube', pastaIds: ['f1'], criadoEm: now, tituloAuto: 'Bolo de fubá' }),
    link({ id: 'b', plataforma: 'x', criadoEm: now - 40 * 864e5, nota: 'ler depois' }),
    link({ id: 'c', arquivadoEm: 1, criadoEm: now }),
    link({ id: 'd', pastaIds: ['sumiu'], criadoEm: now - 1000 }),
  ];
  const ids = (view: string, f = {}) => visibleLinks(links, folders, view, { ...EMPTY_FILTERS, ...f }).map(l => l.id);
  it('separa as telas', () => {
    expect(ids('all')).toEqual(['a', 'd', 'b']);
    expect(ids('archived')).toEqual(['c']);
    expect(ids('f1')).toEqual(['a']);
    expect(ids('none')).toEqual(['d', 'b']);
  });
  it('busca em título automático, nota e nome da pasta', () => {
    expect(ids('all', { q: 'fubá' })).toEqual(['a']);
    expect(ids('all', { q: 'DEPOIS' })).toEqual(['b']);
    expect(ids('all', { q: 'receitas' })).toEqual(['a']);
  });
  it('filtra por origem, pasta e data', () => {
    expect(ids('all', { plats: ['x'] })).toEqual(['b']);
    expect(ids('all', { fp: ['none'] })).toEqual(['d', 'b']);
    expect(ids('all', datePreset(7, now))).toEqual(['a', 'd']);
  });
  it('conta filtros ativos', () => {
    expect(filterCount({ ...EMPTY_FILTERS, q: ' ', fp: ['f1'] }, 'f1')).toBe(0);
    expect(filterCount({ ...EMPTY_FILTERS, q: 'a', fp: ['f1'], from: '2026-01-01' }, 'all')).toBe(3);
  });
});

describe('importação', () => {
  it('soma sem duplicar e reaproveita pasta de mesmo nome', () => {
    const folders: Folder[] = [{ id: 'f1', nome: 'Receitas' }];
    const links = [link({ chave: parsed('https://site.com/a').key })];
    const plan = planImport({ folders: [{ id: 'z', nome: 'receitas' }, { id: 'y', nome: 'Nova' }], links: [
      { url: 'https://site.com/a', pastaId: 'z' }, { url: 'https://site.com/b', pastaId: 'z', titulo: 'B' }, { url: 'nada' },
    ] }, folders, links)!;
    expect(plan.folders.map(f => f.nome)).toEqual(['Nova']);
    expect(plan.links).toHaveLength(1);
    expect(plan.links[0]).toMatchObject({ titulo: 'B', pastaIds: ['f1'] });
    expect(plan).toMatchObject({ dup: 1, bad: 1 });
  });
  it('recusa arquivo sem dados', () => { expect(planImport({ nada: 1 }, [], [])).toBeNull(); });
});

describe('cartão inteligente', () => {
  it('classifica o tipo de conteúdo', () => {
    expect(kindOf(link({ plataforma: 'youtube', tipo: 'Vídeo' }))).toBe('video');
    expect(kindOf(link({ plataforma: 'instagram', tipo: 'Reel' }))).toBe('video');
    expect(kindOf(link({ plataforma: 'x', tipo: 'Post' }))).toBe('post');
    expect(kindOf(link({ plataforma: 'youtube', tipo: 'Canal' }))).toBe('profile');
    expect(kindOf(link({ plataforma: 'web', leitura: 6 }))).toBe('article');
    expect(kindOf(link({ plataforma: 'web' }))).toBe('site');
    expect(kindOf(link({ plataforma: 'web', duracao: 90 }))).toBe('video');
  });
  it('formata duração', () => {
    expect(fmtDuration(45)).toBe('0:45');
    expect(fmtDuration(253)).toBe('4:13');
    expect(fmtDuration(3723)).toBe('1:02:03');
  });
  it('mostra o domínio como origem dos sites', () => {
    expect(originOf(link({ plataforma: 'web', url: 'https://www.blog.com/a', leitura: 4 }))).toBe('blog');
    expect(originOf(link({ plataforma: 'youtube', tipo: 'Short' }))).toBe('YouTube');
  });
  it('só mostra resumo quando acrescenta algo', () => {
    expect(summaryOf(link({ plataforma: 'web', descricao: 'Como arrumar uma sala pequena', tituloAuto: 'Sala pequena' }))).toBe('Como arrumar uma sala pequena');
    expect(summaryOf(link({ plataforma: 'web', descricao: 'Sala pequena: dez ideias', tituloAuto: 'Sala pequena: dez ideias para você' }))).toBe('');
    expect(summaryOf(link({ plataforma: 'x', tipo: 'Post', descricao: 'texto do post' }))).toBe('');
  });
  it('aproveita só o que veio do preview', () => {
    expect(extrasOf(null)).toEqual({});
    expect(extrasOf({ title: 'T', image: 'http://inseguro/a.jpg', duracao: 0, leitura: 5, icone: 'https://a.com/i.png' })).toEqual({ tituloAuto: 'T', leitura: 5, icone: 'https://a.com/i.png' });
  });
});

describe('pasta automática', () => {
  const t = (id: string, tema: string, o: Partial<Link> = {}) => link({ id, tema, ...o });
  const pasta = (id: string, nome: string, o: Partial<Folder> = {}): Folder => ({ id, nome, ...o });
  it('só cria pasta quando há 3 links do mesmo tema', () => {
    expect(planAutoFolders([t('a', 'receitas'), t('b', 'receitas')], [])).toEqual([]);
    const p = planAutoFolders([t('a', 'receitas'), t('b', 'Receita'), t('c', 'receitas')], []);
    expect(p).toEqual([{ folderId: null, nome: 'Receitas', linkIds: ['a', 'b', 'c'] }]);
  });
  it('entra em pasta que já existe com o mesmo nome, mesmo com um link só', () => {
    const p = planAutoFolders([t('a', 'decoração')], [pasta('f1', 'Decoracao')]);
    expect(p).toEqual([{ folderId: 'f1', nome: 'Decoracao', linkIds: ['a'] }]);
  });
  it('não mexe em link com pasta, arquivado, sem tema ou movido à mão', () => {
    const ls = [t('a', 'pet', { pastaIds: ['f9'] }), t('b', 'pet', { arquivadoEm: 5 }), t('c', ''), t('d', 'pet', { pastaManual: true }), t('e', 'pet')];
    expect(planAutoFolders(ls, [])).toEqual([]);
  });
  it('não recria tema dispensado e ignora pasta arquivada', () => {
    const ls = [t('a', 'viagem'), t('b', 'viagem'), t('c', 'viagem')];
    expect(planAutoFolders(ls, [], ['Viagens'])).toEqual([]);
    expect(planAutoFolders(ls, [pasta('f', 'Viagem', { arquivadaEm: 9 })])).toHaveLength(1);
  });
});

describe('ordenar', () => {
  const mk = (id: string, titulo: string, url: string, criadoEm: number) => ({ id, titulo, url, criadoEm, plataforma: 'web' } as any);
  const ls = [mk('a', 'banana', 'https://zeta.com/a', 1), mk('b', 'Água', 'https://alfa.com/b', 3), mk('c', 'maçã 10', 'https://alfa.com/c', 2), mk('d', 'maçã 2', 'https://beta.com/d', 4)];
  const ids = (s: any) => sortLinks(ls, s).map(l => l.id).join('');
  it('data', () => { expect(ids('new')).toBe('dbca'); expect(ids('old')).toBe('acbd'); });
  it('nome ignora acento e caixa, números em ordem natural', () => { expect(ids('name')).toBe('badc'); expect(ids('name-desc')).toBe('cdab'); });
  it('não altera a lista original', () => { sortLinks(ls, 'name'); expect(ls[0].id).toBe('a'); });
});

describe('tags', () => {
  const f = (id: string) => ({ id, nome: id } as any);
  it('lê o formato antigo e o novo', () => {
    expect(tagsOf({ pastaId: 'a' })).toEqual(['a']);
    expect(tagsOf({ pastaIds: ['a', 'b', 'a'] })).toEqual(['a', 'b']);
    expect(tagsOf({ pastaId: null })).toEqual([]);
  });
  it('normaliza e remove o campo antigo', () => {
    const n = normLink({ ...link({}), pastaId: 'a' } as any) as any;
    expect(n.pastaIds).toEqual(['a']); expect('pastaId' in n).toBe(false);
  });
  it('link com várias tags aparece em cada uma e conta uma vez em Todos', () => {
    const folders = [f('a'), f('b')];
    const ls = [link({ id: '1', pastaIds: ['a', 'b'] }), link({ id: '2', pastaIds: [] })];
    const ids = (v: string) => visibleLinks(ls, folders, v as any, EMPTY_FILTERS).map(l => l.id);
    expect(ids('a')).toEqual(['1']); expect(ids('b')).toEqual(['1']); expect(ids('none')).toEqual(['2']); expect(ids('all').sort()).toEqual(['1', '2']);
  });
  it('filtro por tags vale para qualquer uma das escolhidas', () => {
    const folders = [f('a'), f('b'), f('c')];
    const ls = [link({ id: '1', pastaIds: ['a'] }), link({ id: '2', pastaIds: ['b', 'c'] }), link({ id: '3' })];
    const r = visibleLinks(ls, folders, 'all', { ...EMPTY_FILTERS, fp: ['c', 'none'] }).map(l => l.id).sort();
    expect(r).toEqual(['2', '3']);
  });
});

describe('tipo do link', () => {
  it('filtra por tipo, com "none" para não identificado', () => {
    const ls = [link({ id: '1', categoria: 'loja' }), link({ id: '2', categoria: 'artigo' }), link({ id: '3' })];
    const ids = (k: string[]) => visibleLinks(ls, [], 'all', { ...EMPTY_FILTERS, kinds: k }).map(l => l.id).sort();
    expect(ids(['loja'])).toEqual(['1']); expect(ids(['artigo', 'none'])).toEqual(['2', '3']); expect(ids([]).length).toBe(3);
  });
});

describe('lojas', () => {
  it('reconhece a loja e tira o nome do endereço quando há', () => {
    expect(storeOf('https://shopee.com.br/product/1676569134/43786565419')).toEqual({ name: 'Shopee', title: '' });
    expect(storeOf('https://shopee.com.br/Fone-Bluetooth-sem-fio-i.123.456?x=1')?.title).toBe('Fone Bluetooth sem fio');
    expect(storeOf('https://www.amazon.com.br/Echo-Dot-5a-gera%C3%A7%C3%A3o/dp/B09B8V1LZ3')?.title).toBe('Echo Dot 5a geração');
    expect(storeOf('https://produto.mercadolivre.com.br/MLB-123456-tenis-de-corrida-_JM')?.title).toBe('Tenis de corrida');
    expect(storeOf('https://site.com/a')).toBeNull();
  });
});

describe('texto compartilhado', () => {
  it('vira título e descrição', () => {
    expect(fromShareText('Confira Fone Bluetooth TWS sem fio por R$29,90. Compre na Shopee agora! https://s.shopee.com.br/abc')?.tituloAuto).toBe('Fone Bluetooth TWS sem fio');
    expect(fromShareText('Tênis de corrida leve na Shopee https://s.shopee.com.br/x')?.tituloAuto).toBe('Tênis de corrida leve');
    expect(fromShareText('🔥 https://x.com')).toBeNull();
  });
});

describe('busca unificada', () => {
  const folders = [{ id: 'm', nome: 'Música', cor: 0, criadaEm: 0 }, { id: 'r', nome: 'Receitas', cor: 1, criadaEm: 0 }] as Folder[];
  const ls = [
    link({ id: '1', titulo: 'Playlist de jazz', pastaIds: ['m'] }),
    link({ id: '2', titulo: 'Bolo de cenoura', resumoIA: 'Receita fácil de bolo' }),
    link({ id: '3', titulo: 'Outra coisa', arquivadoEm: 1 }),
  ];
  it('Tudo e Tags devolvem os mesmos links', () => {
    const q = (v: string, s: string) => visibleLinks(ls, folders, v as any, { ...EMPTY_FILTERS, q: s }).map(l => l.id);
    expect(q('tags', 'musica')).toEqual(q('all', 'musica'));
    expect(q('tags', 'musica')).toEqual(['1']);
    expect(q('all', 'facil')).toEqual(['2']);
  });
  it('acha tags pelo nome, sem acento', () => {
    expect(matchingTags(folders, 'musi').map(f => f.id)).toEqual(['m']);
    expect(matchingTags(folders, '  ')).toEqual([]);
  });
});

describe('notas', () => {
  it('nota nasce sem link, fora da IA e com a tag', async () => {
    const { newNote, isNote, listStats, ordered, noteTitle, cleanList } = await import('../src/lib/notes');
    const n = newNote('n1', ['f1'], true, 10);
    expect(isNote(n)).toBe(true);
    expect(n.iaEm).toBeTruthy();
    expect(n.pastaIds).toEqual(['f1']);
    expect(n.lista?.length).toBe(1);
    const lista = [{ id: 'a', t: 'linha', ok: true }, { id: 'b', t: 'agulha', ok: false }, { id: 'c', t: '', ok: false }];
    expect(listStats({ lista })).toEqual({ total: 2, done: 1 });
    expect(ordered(lista).map(i => i.id)).toEqual(['b', 'c', 'a']);
    expect(noteTitle({ titulo: '', nota: '', lista })).toBe('linha');
    expect(noteTitle({ titulo: '', nota: '\n Comprar\nmais', lista })).toBe('Comprar');
    expect(cleanList([{ t: 'x' }, 3, null])).toHaveLength(1);
    expect(cleanList('x')).toBeUndefined();
  });
  it('na tag, notas primeiro; a busca acha item da lista', () => {
    const folders = [{ id: 'f1', nome: 'Artesanato', cor: 0, criadaEm: 0 }] as Folder[];
    const ls = [
      link({ id: 'l1', titulo: 'Vídeo de tricô', pastaIds: ['f1'], criadoEm: 9 }),
      link({ id: 'n1', url: '', chave: 'nota:n1', titulo: 'Comprar', pastaIds: ['f1'], criadoEm: 1, lista: [{ id: 'a', t: 'Agulha circular', ok: false }] }),
    ];
    expect(visibleLinks(ls, folders, 'f1', EMPTY_FILTERS).map(l => l.id)).toEqual(['n1', 'l1']);
    expect(visibleLinks(ls, folders, 'all', EMPTY_FILTERS).map(l => l.id)).toEqual(['l1', 'n1']);
    expect(visibleLinks(ls, folders, 'all', { ...EMPTY_FILTERS, q: 'agulha' }).map(l => l.id)).toEqual(['n1']);
  });
  it('importa nota sem link e mantém a lista', async () => {
    const { planImport } = await import('../src/lib/dataio');
    const r = planImport({ folders: [], links: [{ url: '', titulo: 'Compras', lista: [{ t: 'Fio', ok: false }], pastaIds: [] }, { url: '' }] }, [], []);
    expect(r!.links).toHaveLength(1);
    expect(r!.links[0].lista?.[0].t).toBe('Fio');
    expect(r!.bad).toBe(1);
  });
});

describe('tags em ordem alfabética', () => {
  it('ignora acento e maiúscula', async () => {
    const { byName } = await import('../src/lib/folders');
    expect(byName([{ nome: 'Viagem' }, { nome: 'arte' }, { nome: 'Ácido' }, { nome: 'Música' }, { nome: 'casa' }]).map(f => f.nome)).toEqual(['Ácido', 'arte', 'casa', 'Música', 'Viagem']);
  });
});

describe('leitura atrasada do servidor', () => {
  it('não apaga o que acabou de ser gravado nem traz de volta o que foi excluído', async () => {
    const { mergeFresh, saveMany, removeMany } = await import('../src/actions');
    const novo = link({ id: 'novo', titulo: 'Recém salvo' }), velho = link({ id: 'velho', titulo: 'Velho' });
    await saveMany('links', [novo]).catch(() => {});
    await removeMany('links', ['velho']).catch(() => {});
    const r = mergeFresh('links', [velho, link({ id: 'outro' })]).map(l => l.id).sort();
    expect(r).toEqual(['novo', 'outro']);
  });
});

describe('link do atalho', () => {
  it('acha o link mesmo com texto e espaços junto', async () => {
    const { linkIn } = await import('../src/lib/setup');
    const raw = decodeURIComponent('salvar=Veja%20este%20post%20https%3A%2F%2Fwww.instagram.com%2Fp%2Fabc%2F%3Figsh%3D1%20legal').replace(/^salvar=/, '');
    expect(linkIn(raw)).toBe('https://www.instagram.com/p/abc/?igsh=1');
  });
});
describe('link sem https', () => {
  it('completa o endereço', async () => {
    const { linkIn } = await import('../src/lib/setup');
    expect(linkIn('olha www.instagram.com/p/abc/')).toBe('https://www.instagram.com/p/abc/');
    expect(linkIn('só texto')).toBeNull();
  });
});

describe('ordem Mais relevantes', () => {
  const d = (s: string) => new Date(s).getTime();
  const L = (id: string, criadoEm: number, extra: Partial<Link> = {}) => ({ id, url: 'https://a.com/' + id, nota: '', pastaIds: [], criadoEm, plataforma: 'web', ...extra } as unknown as Link);
  const item = (ok: boolean) => ({ id: Math.random().toString(36), t: 'x', ok });
  it('lista em aberto, depois o último dia salvo, depois o resto do mais novo ao mais antigo', () => {
    const links = [
      L('velho', d('2026-11-01T10:00')),
      L('feita', d('2026-11-21T10:00'), { lista: [item(true)] }),
      L('lista', d('2026-11-20T10:00'), { lista: [item(true), item(false)] }),
      L('meio', d('2026-11-25T10:00')),
      L('hoje1', d('2026-12-05T09:00')),
      L('hoje2', d('2026-12-05T20:00'), { lista: [item(false)] }),
    ];
    expect(sortLinks(links, 'rel').map(l => l.id)).toEqual(['hoje2', 'lista', 'hoje1', 'meio', 'feita', 'velho']);
  });
});

describe('nome do site na origem', () => {
  it('tira www, subdomínio e extensão', async () => {
    const { siteName } = await import('../src/lib/platforms');
    expect(siteName('casaecozinha.com.br')).toBe('casaecozinha');
    expect(siteName('meli.la')).toBe('meli');
    expect(siteName('www.jardimdomundo.com')).toBe('jardimdomundo');
    expect(siteName('news.ycombinator.com')).toBe('ycombinator');
    expect(siteName('bbc.co.uk')).toBe('bbc');
    expect(siteName('m.folha.uol.com.br')).toBe('uol');
    expect(siteName('localhost')).toBe('localhost');
  });
});

describe('nome do navegador', () => {
  const as = async (ua: string) => { Object.defineProperty(globalThis, 'navigator', { value: { userAgent: ua, maxTouchPoints: 5 }, configurable: true }); return (await import('../src/lib/setup')).browserName(); };
  it('reconhece os navegadores do iPhone e do Android', async () => {
    expect(await as('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1')).toBe('Chrome');
    expect(await as('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')).toBe('Safari');
    expect(await as('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15')).toBe('Firefox');
    expect(await as('Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36')).toBe('Samsung Internet');
    expect(await as('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36')).toBe('Chrome');
    expect(await as('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148')).toBe('');
  });
});

describe('título sem aspas e começando por letra ou número', () => {
  it('limpa aspas e símbolos do começo', async () => {
    const { tidyTitle } = await import('../src/lib/platforms');
    expect(tidyTitle('“Bolo de cenoura”')).toBe('Bolo de cenoura');
    expect(tidyTitle('"Receita" da vó')).toBe('Receita da vó');
    expect(tidyTitle('— 10 dicas de jardim')).toBe('10 dicas de jardim');
    expect(tidyTitle('Pão d\'água')).toBe("Pão d'água");
    expect(tidyTitle('«Ótimo»')).toBe('Ótimo');
  });
});
