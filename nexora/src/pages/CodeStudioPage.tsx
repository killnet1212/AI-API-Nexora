import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FilePlus, FolderPlus, Save, Trash2, Pencil, Play, Square, RefreshCw,
  Terminal as TerminalIcon, ChevronRight, ChevronDown, FileCode2, FileText as FileTextIcon,
  X, Sparkles, PanelRightClose, PanelRightOpen, Check, AlertTriangle, ExternalLink,
  Copy, ClipboardPaste, Scissors, TextSelect, Link2,
} from 'lucide-react';
import { basicSetup } from 'codemirror';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { json } from '@codemirror/lang-json';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { markdown } from '@codemirror/lang-markdown';
import { apiGet, apiSend } from '../lib/api';
import { useUi, useChats } from '../lib/store';
import { mdToHtml } from '../lib/md';

import CodeStudioLogo from '../components/logo/CodeStudioLogo';
import type { FileNode } from '../lib/types';

interface Tab {
  path: string;
  name: string;
}

interface TermLine {
  kind: 'in' | 'out' | 'err' | 'sys';
  text: string;
}

function langFor(path: string) {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  if (['js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs'].includes(ext)) return javascript({ typescript: ext.includes('ts'), jsx: ext.includes('x') });
  if (ext === 'py') return python();
  if (ext === 'json') return json();
  if (['html', 'htm', 'vue', 'svg'].includes(ext)) return html();
  if (['css', 'scss'].includes(ext)) return css();
  if (['md', 'markdown'].includes(ext)) return markdown();
  return [];
}

function iconFor(name: string) {
  if (/\.(js|jsx|ts|tsx|py|json|css|html|md)$/i.test(name)) return FileCode2;
  return FileTextIcon;
}

/** Live Server URL that works behind the preview proxy */
function liveUrl(port: number): string {
  const { protocol, hostname, host, port: lp } = window.location;
  if (hostname === 'localhost' || hostname === '127.0.0.1') return `${protocol}//${hostname}:${port}`;
  // preview host looks like 5173-<sandbox>.e2b.app → replace port segment
  const dash = host.indexOf('-');
  if (dash > 0) return `${protocol}//${port}${host.slice(dash)}`;
  return `${protocol}//${hostname}:${port}`;
}

export default function CodeStudioPage() {
  const toast = useUi((s) => s.toast);
  const defaultModel = useChats((s) => s.defaultModel);

  const [tree, setTree] = useState<FileNode[]>([]);
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState<null | 'file' | 'dir'>(null);
  const [createName, setCreateName] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const [bottomTab, setBottomTab] = useState<'term' | 'diag'>('term');
  const [lines, setLines] = useState<TermLine[]>([
    { kind: 'sys', text: 'Nexora Terminal — рабочая область workspace/. Команда выполняется после подтверждения.' },
  ]);
  const [cmd, setCmd] = useState('');
  const [cmdBusy, setCmdBusy] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [live, setLive] = useState<{ running: boolean; port?: number }>({ running: false });
  const [livePort, setLivePort] = useState('4173');
  const [liveBusy, setLiveBusy] = useState(false);
  const [editorMenu, setEditorMenu] = useState<{ x: number; y: number; hasSel: boolean } | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiInput, setAiInput] = useState('');
  const [aiMsgs, setAiMsgs] = useState<{ role: 'user' | 'assistant'; content: string }[]>([
    { role: 'assistant', content: 'Привет! Я AI-помощник Code Studio. Спросите про открытый код — отвечу с учётом содержимого файла.' },
  ]);

  const editorHost = useRef<HTMLDivElement>(null);
  const editorMenuRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const termRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<string | null>(null);
  activeRef.current = active;

  const loadTree = useCallback(() => {
    apiGet<{ tree: FileNode[] }>('/api/fs/tree').then((r) => setTree(r.tree)).catch(() => undefined);
  }, []);

  // Открытие файла, выбранного на странице «Файлы»
  useEffect(() => {
    const p = sessionStorage.getItem('nexora:openFile');
    if (!p) return;
    sessionStorage.removeItem('nexora:openFile');
    const t = window.setTimeout(() => openFile(p, p.split('/').pop() || p), 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadTree();
    apiGet<{ running: boolean; port?: number }>('/api/live/status').then(setLive).catch(() => undefined);
  }, [loadTree]);

  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (editorMenuRef.current && editorMenuRef.current.contains(e.target as Node)) return;
      setEditorMenu(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setEditorMenu(null); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  /* ---------- editor ---------- */
  const save = useCallback(async () => {
    const path = activeRef.current;
    const view = viewRef.current;
    if (!path || !view) return;
    setSaving(true);
    try {
      await apiSend('/api/fs/file', 'PUT', { path, content: view.state.doc.toString() });
      setDirty(false);
      toast('Файл сохранён', 'ok');
      loadTree();
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  }, [toast, loadTree]);

  useEffect(() => {
    if (!active || !editorHost.current) return;
    let cancelled = false;
    let view: EditorView | null = null;
    apiGet<{ content: string }>(`/api/fs/file?path=${encodeURIComponent(active)}`)
      .then((r) => {
        if (cancelled || !editorHost.current) return;
        view = new EditorView({
          state: EditorState.create({
            doc: r.content,
            extensions: [
              basicSetup,
              langFor(active),
              EditorView.theme({
                '&': { height: '100%', backgroundColor: 'transparent', fontSize: '13.5px' },
                '.cm-scroller': { fontFamily: "'JetBrains Mono','Cascadia Code',ui-monospace,monospace", overflow: 'auto' },
                '.cm-gutters': { background: '#0c0c0f', border: 'none', color: '#4b4b55' },
                '.cm-activeLine': { backgroundColor: 'rgba(255,255,255,0.025)' },
                '.cm-activeLineGutter': { background: 'transparent', color: '#a1a1aa' },
                '.cm-cursor': { borderLeftColor: '#ff8a1e' },
                '.cm-selectionBackground, ::selection': { backgroundColor: 'rgba(255,138,30,0.28) !important' },
                '.cm-panels': { background: '#101013', borderColor: 'rgba(255,255,255,0.08)', color: '#e4e4e7' },
                '.cm-searchMatch': { backgroundColor: 'rgba(255,138,30,0.30)' },
                '.cm-tooltip': { background: '#16161a', border: '1px solid rgba(255,255,255,0.12)', color: '#e4e4e7' },
              }),
              EditorView.updateListener.of((u) => {
                if (u.docChanged) setDirty(true);
              }),
              EditorView.domEventHandlers({
                contextmenu: (e, view) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const sel = view.state.selection.main;
                  const text = view.state.sliceDoc(sel.from, sel.to);
                  setEditorMenu({ x: Math.min(e.clientX, window.innerWidth - 230), y: Math.min(e.clientY, window.innerHeight - 170), hasSel: text.length > 0 });
                  return true;
                },
              }),
              keymap.of([
                {
                  key: 'Mod-s',
                  run: () => {
                    void save();
                    return true;
                  },
                },
              ]),
            ],
          }),
          parent: editorHost.current,
        });
        viewRef.current = view;
        setDirty(false);
      })
      .catch((e) => toast(`Не открыть файл: ${e.message}`, 'error'));
    return () => {
      cancelled = true;
      view?.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  /* ---------- editor context menu ---------- */
  const closeEditorMenu = () => setEditorMenu(null);
  const copyEditor = async () => {
    const view = viewRef.current;
    setEditorMenu(null);
    if (!view) return;
    const sel = view.state.selection.main;
    const text = view.state.sliceDoc(sel.from, sel.to);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast('Скопировано', 'ok');
    } catch { toast('Не удалось скопировать', 'error'); }
  };
  const cutEditor = async () => {
    const view = viewRef.current;
    setEditorMenu(null);
    if (!view) return;
    const sel = view.state.selection.main;
    const text = view.state.sliceDoc(sel.from, sel.to);
    if (!text) return;
    try { await navigator.clipboard.writeText(text); } catch { /* noop */ }
    view.dispatch({ changes: { from: sel.from, to: sel.to, insert: '' }, selection: { anchor: sel.from } });
    toast('Вырезано', 'ok');
  };
  const pasteEditor = async () => {
    const view = viewRef.current;
    setEditorMenu(null);
    if (!view) return;
    try {
      const text = await navigator.clipboard.readText();
      if (!text) { toast('Буфер обмена пуст', 'error'); return; }
      const sel = view.state.selection.main;
      view.dispatch({
        changes: { from: sel.from, to: sel.to, insert: text },
        selection: { anchor: sel.from + text.length },
      });
      toast('Вставлено', 'ok');
    } catch { toast('Не удалось вставить — используйте Ctrl+V', 'error'); }
  };
  const selectAllEditor = () => {
    const view = viewRef.current;
    setEditorMenu(null);
    if (!view) return;
    view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } });
  };
  const copyLinkEditor = () => {
    setEditorMenu(null);
    navigator.clipboard.writeText(window.location.href).then(
      () => toast('Ссылка скопирована', 'ok'),
      () => toast('Не удалось скопировать ссылку', 'error'),
    );
  };
  const reloadEditor = () => {
    setEditorMenu(null);
    window.location.reload();
  };

  /* ---------- file ops ---------- */
  const openFile = (path: string, name: string) => {
    setTabs((t) => (t.some((x) => x.path === path) ? t : [...t, { path, name }]));
    setActive(path);
  };

  const closeTab = (path: string) => {
    setTabs((t) => {
      const next = t.filter((x) => x.path !== path);
      if (active === path) setActive(next[next.length - 1]?.path || null);
      return next;
    });
  };

  const createNode = async () => {
    if (!createName.trim()) return;
    try {
      if (creating === 'dir') {
        await apiSend('/api/fs/mkdir', 'POST', { path: createName.trim() });
      } else {
        await apiSend('/api/fs/file', 'PUT', { path: createName.trim(), content: '' });
      }
      setCreating(null);
      setCreateName('');
      loadTree();
      toast('Создано', 'ok');
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const doRename = async (path: string) => {
    const target = renameVal.trim();
    if (!target || target === path) {
      setRenaming(null);
      return;
    }
    try {
      await apiSend('/api/fs/mv', 'POST', { from: path, to: target });
      setTabs((t) => t.map((x) => (x.path === path ? { ...x, path: target, name: target.split('/').pop() || x.name } : x)));
      if (active === path) setActive(target);
      setRenaming(null);
      loadTree();
      toast('Переименовано', 'ok');
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const doDelete = async (path: string) => {
    try {
      await apiSend('/api/fs/rm', 'POST', { path });
      setDeleting(null);
      closeTab(path);
      loadTree();
      toast('Удалено', 'ok');
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  /* ---------- terminal ---------- */
  const exec = async () => {
    const c = cmd.trim();
    if (!c || cmdBusy) return;
    setCmd('');
    setHistory((h) => [c, ...h].slice(0, 50));
    setHistIdx(-1);
    setLines((l) => [...l, { kind: 'in', text: c }]);
    setCmdBusy(true);
    try {
      const r = await apiSend<{ stdout: string; stderr: string; code: number; ms: number }>('/api/exec', 'POST', { cmd: c });
      if (r.stdout) setLines((l) => [...l, { kind: 'out', text: r.stdout.replace(/\n$/, '') }]);
      if (r.stderr) setLines((l) => [...l, { kind: 'err', text: r.stderr.replace(/\n$/, '') }]);
      setLines((l) => [...l, { kind: 'sys', text: `— exit ${r.code} · ${r.ms} мс` }]);
    } catch (e: any) {
      setLines((l) => [...l, { kind: 'err', text: e.message || 'Ошибка выполнения' }]);
    } finally {
      setCmdBusy(false);
      setTimeout(() => termRef.current?.scrollTo({ top: termRef.current.scrollHeight }), 30);
    }
  };

  /* ---------- live server ---------- */
  const liveAction = async () => {
    setLiveBusy(true);
    try {
      if (live.running) {
        await apiSend('/api/live/stop', 'POST');
        setLive({ running: false });
        toast('Live Server остановлен', 'ok');
      } else {
        const port = Number(livePort) || 4173;
        const r = await apiSend<{ port: number }>('/api/live/start', 'POST', { port });
        setLive({ running: true, port: r.port });
        toast(`Live Server запущен на порту ${r.port}`, 'ok');
        try { window.open(liveUrl(r.port), '_blank', 'noopener'); } catch { /* ignore */ }
      }
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setLiveBusy(false);
    }
  };

  /* ---------- AI helper ---------- */
  const askAi = async () => {
    const q = aiInput.trim();
    if (!q || aiBusy) return;
    const path = active;
    const code = viewRef.current?.state.doc.toString().slice(0, 6000) || '';
    setAiInput('');
    setAiMsgs((m) => [...m, { role: 'user', content: q }]);
    setAiBusy(true);
    try {
      const r = await apiSend<{ content: string; error?: string }>('/api/chat', 'POST', {
        model: defaultModel,
        system:
          'Ты — встроенный помощник редактора Code Studio. Отвечай по делу, на языке пользователя. ' +
          (path ? `Открыт файл: ${path}.\n\nСодержимое:\n\`\`\`\n${code}\n\`\`\`` : 'Файл не открыт.'),
        messages: [{ role: 'user', content: q }],
        temperature: 0.4,
        maxTokens: 1500,
      });
      setAiMsgs((m) => [...m, { role: 'assistant', content: r.content || r.error || 'Пустой ответ' }]);
    } catch (e: any) {
      setAiMsgs((m) => [...m, { role: 'assistant', content: e.message || 'Ошибка выполнения' }]);
    } finally {
      setAiBusy(false);
    }
  };

  const fileCount = useMemo(() => {
    let n = 0;
    const walk = (nodes: FileNode[]) => nodes.forEach((x) => (x.type === 'file' ? n++ : x.children && walk(x.children)));
    walk(tree);
    return n;
  }, [tree]);

  return (
    <>
      {/* ---------- header ---------- */}
      <header className="px-5 h-[54px] flex items-center gap-3 flex-none border-b border-[var(--color-line)] bg-[rgba(10,10,12,0.7)]">
        <span className="flex items-center gap-2.5 text-[14px] font-bold">
          <CodeStudioLogo size={28} /> Code Studio
        </span>
        <span className="text-[12.5px] text-[var(--color-ink-3)] flex items-center gap-1.5">
          {dirty ? (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--warn)]" /> не сохранено
            </>
          ) : active ? (
            <>
              <Check size={13} className="text-[var(--color-ok)]" /> сохранено
            </>
          ) : (
            <>{fileCount} файлов</>
          )}
        </span>

        <div className="ml-auto flex items-center gap-2">
          <button className="nx-btn h-9" onClick={save} disabled={!active || !dirty}>
            <Save size={15} /> Сохранить <kbd className="text-[10.5px] opacity-60">Ctrl+S</kbd>
          </button>

          {/* live server */}
          <div className="flex items-center gap-1.5 pl-2.5 border-l border-[var(--color-line)]">
            <input
              className="nx-input h-9 w-[74px] px-2 text-center font-mono text-[13px]"
              value={livePort}
              onChange={(e) => setLivePort(e.target.value.replace(/\D/g, '').slice(0, 5))}
              disabled={live.running}
              title="Порт Live Server"
            />
            <button className="nx-btn h-9" onClick={liveAction} disabled={liveBusy}>
              {liveBusy ? (
                <RefreshCw size={14} className="animate-spin" />
              ) : live.running ? (
                <Square size={13} />
              ) : (
                <Play size={14} />
              )}
              {live.running ? 'Остановить' : 'Live Server'}
            </button>
            {live.running && live.port && (
              <a className="nx-btn h-9" href={liveUrl(live.port)} target="_blank" rel="noreferrer">
                <ExternalLink size={14} /> Открыть
              </a>
            )}
          </div>

          <button
            className="nx-btn h-9"
            style={aiOpen ? { borderColor: 'rgba(255,138,30,0.5)', color: 'var(--accent)' } : undefined}
            onClick={() => setAiOpen((v) => !v)}
          >
            <Sparkles size={15} /> AI-помощник
            {aiOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
          </button>
        </div>
      </header>

      {/* ---------- main ---------- */}
      <div className="flex-1 flex min-h-0">
        {/* file tree */}
        <aside className="w-[252px] flex-none border-r border-[var(--color-line)] flex flex-col bg-[rgba(8,8,10,0.55)]">
          <div className="flex items-center justify-between px-3.5 h-11 border-b border-[var(--color-line)]">
            <span className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#55555f]">Файлы</span>
            <span className="flex gap-0.5">
              <button className="w-7 h-7 rounded-md grid place-items-center hover:bg-[rgba(255,255,255,0.08)] text-[var(--color-ink-2)]" title="Новый файл" onClick={() => { setCreating('file'); setCreateName(''); }}>
                <FilePlus size={14} />
              </button>
              <button className="w-7 h-7 rounded-md grid place-items-center hover:bg-[rgba(255,255,255,0.08)] text-[var(--color-ink-2)]" title="Новая папка" onClick={() => { setCreating('dir'); setCreateName(''); }}>
                <FolderPlus size={14} />
              </button>
              <button className="w-7 h-7 rounded-md grid place-items-center hover:bg-[rgba(255,255,255,0.08)] text-[var(--color-ink-2)]" title="Обновить" onClick={loadTree}>
                <RefreshCw size={14} />
              </button>
            </span>
          </div>

          {creating && (
            <div className="px-2.5 py-2 border-b border-[var(--color-line)] flex gap-1.5">
              <input
                autoFocus
                className="nx-input h-8 text-[13px] flex-1"
                placeholder={creating === 'dir' ? 'имя папки' : 'имя файла.txt'}
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') createNode();
                  if (e.key === 'Escape') setCreating(null);
                }}
              />
              <button className="nx-btn h-8 px-2.5" onClick={createNode}><Check size={14} /></button>
              <button className="nx-btn h-8 px-2.5" onClick={() => setCreating(null)}><X size={14} /></button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto py-2 px-1.5">
            {tree.length === 0 && (
              <div className="px-3 py-6 text-[12.5px] text-[var(--color-ink-3)] leading-relaxed">
                Рабочая область пуста. Создайте файл или откройте стартовые проекты ниже.
              </div>
            )}
            <Tree
              nodes={tree}
              depth={0}
              active={active}
              onOpen={openFile}
              renaming={renaming}
              renameVal={renameVal}
              setRenameVal={setRenameVal}
              onRenameStart={(p) => { setRenaming(p); setRenameVal(p); }}
              onRenameCommit={doRename}
              onRenameCancel={() => setRenaming(null)}
              deleting={deleting}
              onDeleteAsk={setDeleting}
              onDelete={doDelete}
              onDeleteCancel={() => setDeleting(null)}
            />
          </div>
        </aside>

        {/* editor column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* tabs */}
          <div className="flex items-stretch h-10 border-b border-[var(--color-line)] bg-[rgba(8,8,10,0.4)] overflow-x-auto flex-none">
            {tabs.length === 0 && (
              <div className="flex items-center px-4 text-[12.5px] text-[var(--color-ink-3)]">
                Откройте файл слева — редактор с подсветкой и автодополнением
              </div>
            )}
            {tabs.map((t) => (
              <div
                key={t.path}
                className={`flex items-center gap-2 pl-3 pr-2 text-[13px] border-r border-[var(--color-line)] cursor-pointer select-none ${
                  active === t.path ? 'bg-[#101013] text-white' : 'text-[var(--color-ink-2)] hover:bg-[rgba(255,255,255,0.03)]'
                }`}
                onClick={() => setActive(t.path)}
                title={t.path}
              >
                <span className={active === t.path ? 'text-[var(--accent)]' : 'text-[var(--color-ink-3)]'}>
                  {(() => {
                    const I = iconFor(t.name);
                    return <I size={13} />;
                  })()}
                </span>
                <span className="max-w-[160px] truncate">{t.name}</span>
                {active === t.path && dirty && <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />}
                <button
                  className="w-5 h-5 rounded grid place-items-center hover:bg-[rgba(255,255,255,0.12)]"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(t.path);
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>

          {/* editor */}
          <div className="flex-1 min-h-0 relative">
            {!active && (
              <div className="absolute inset-0 grid place-items-center pointer-events-none">
                <div className="text-center">
                  <CodeStudioLogo size={64} className='mx-auto' />
                  <div className="text-[15px] font-semibold mt-4 text-[var(--color-ink-2)]">Редактор пуст</div>
                  <div className="text-[13px] text-[var(--color-ink-3)] mt-1">Выберите файл в дереве слева</div>
                </div>
              </div>
            )}
            <div ref={editorHost} className="absolute inset-0" style={{ display: active ? 'block' : 'none' }} />
            {editorMenu && (
              <div
                ref={editorMenuRef}
                className="nx-editor-menu"
                style={{ left: editorMenu.x, top: editorMenu.y }}
                role="menu"
                aria-label="Действия редактора"
              >
                <button className="nx-editor-menu-item" role="menuitem" disabled={!editorMenu.hasSel} onClick={(e) => { e.stopPropagation(); copyEditor(); }}><Copy size={15} /> Копировать</button>
                <button className="nx-editor-menu-item" role="menuitem" disabled={!editorMenu.hasSel} onClick={(e) => { e.stopPropagation(); cutEditor(); }}><Scissors size={15} /> Вырезать</button>
                <button className="nx-editor-menu-item" role="menuitem" onClick={(e) => { e.stopPropagation(); pasteEditor(); }}><ClipboardPaste size={15} /> Вставить</button>
                <div className="nx-editor-menu-sep" role="separator" />
                <button className="nx-editor-menu-item" role="menuitem" onClick={(e) => { e.stopPropagation(); selectAllEditor(); }}><TextSelect size={15} /> Выбрать всё</button>
                <button className="nx-editor-menu-item" role="menuitem" onClick={(e) => { e.stopPropagation(); copyLinkEditor(); }}><Link2 size={15} /> Копировать ссылку</button>
                <button className="nx-editor-menu-item" role="menuitem" onClick={(e) => { e.stopPropagation(); reloadEditor(); }}><RefreshCw size={15} /> Обновить</button>
              </div>
            )}
          </div>

          {/* bottom panel */}
          <div className="h-[220px] flex-none border-t border-[var(--color-line)] flex flex-col bg-[rgba(8,8,10,0.6)]">
            <div className="flex items-center h-9 px-2 gap-1 border-b border-[var(--color-line)]">
              <button
                className={`px-3 h-7 rounded-md text-[12.5px] flex items-center gap-1.5 ${bottomTab === 'term' ? 'bg-[rgba(255,138,30,0.14)] text-white' : 'text-[var(--color-ink-2)] hover:bg-[rgba(255,255,255,0.05)]'}`}
                onClick={() => setBottomTab('term')}
              >
                <TerminalIcon size={13} /> Терминал
              </button>
              <button
                className={`px-3 h-7 rounded-md text-[12.5px] flex items-center gap-1.5 ${bottomTab === 'diag' ? 'bg-[rgba(255,138,30,0.14)] text-white' : 'text-[var(--color-ink-2)] hover:bg-[rgba(255,255,255,0.05)]'}`}
                onClick={() => setBottomTab('diag')}
              >
                <AlertTriangle size={13} /> Диагностика
              </button>
              <span className="ml-auto text-[11.5px] text-[var(--color-ink-3)] pr-2">
                {live.running ? `Live :${live.port}` : 'workspace/'}
              </span>
            </div>

            {bottomTab === 'term' ? (
              <>
                <div ref={termRef} className="flex-1 overflow-y-auto px-4 py-2.5 font-mono text-[12.5px] leading-relaxed">
                  {lines.map((l, i) => (
                    <div
                      key={i}
                      className="whitespace-pre-wrap break-all"
                      style={{
                        color:
                          l.kind === 'in' ? '#ffb347' :
                          l.kind === 'err' ? '#fca5a5' :
                          l.kind === 'sys' ? '#6e6e78' : '#d4d4d8',
                      }}
                    >
                      {l.kind === 'in' ? `$ ${l.text}` : l.text}
                    </div>
                  ))}
                  {cmdBusy && <div className="text-[var(--color-ink-3)]">выполняется...</div>}
                </div>
                <div className="flex items-center gap-2 px-3 py-2 border-t border-[var(--color-line)]">
                  <span className="text-[var(--accent)] font-mono text-[13px]">$</span>
                  <input
                    className="flex-1 bg-transparent outline-none font-mono text-[13px] placeholder:text-[var(--color-ink-3)]"
                    placeholder="введите команду и нажмите Enter..."
                    value={cmd}
                    onChange={(e) => setCmd(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') exec();
                      if (e.key === 'ArrowUp' && history.length) {
                        e.preventDefault();
                        const i = Math.min(histIdx + 1, history.length - 1);
                        setHistIdx(i);
                        setCmd(history[i]);
                      }
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        const i = Math.max(histIdx - 1, -1);
                        setHistIdx(i);
                        setCmd(i >= 0 ? history[i] : '');
                      }
                    }}
                    disabled={cmdBusy}
                  />
                  <button className="nx-btn h-8 px-3" onClick={exec} disabled={cmdBusy || !cmd.trim()}>
                    <Play size={13} /> Запуск
                  </button>
                </div>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 text-[13px]">
                <DiagRow ok label="Файлов в рабочей области" value={String(fileCount)} />
                <DiagRow ok={active ? dirty : true} label={active ? 'Активный файл' : 'Активный файл'} value={active ? `${active}${dirty ? ' · изменения не сохранены' : ' · сохранён'}` : 'не открыт'} />
                <DiagRow ok={live.running} label="Live Server" value={live.running ? `работает на :${live.port}` : 'остановлен'} />
                <DiagRow ok label="Подсветка синтаксиса" value="активна · поиск Ctrl+F · сохранение Ctrl+S" />
                <div className="pt-1 text-[12.5px] text-[var(--color-ink-3)]">
                  Полная диагностика проекта: Инструменты → Отладка.
                </div>
              </div>
            )}
          </div>
        </div>

        {/* AI drawer */}
        {aiOpen && (
          <aside className="w-[350px] flex-none border-l border-[var(--color-line)] flex flex-col bg-[rgba(10,10,12,0.75)] nx-fade-in">
            <div className="flex items-center justify-between px-4 h-11 border-b border-[var(--color-line)]">
              <span className="text-[13.5px] font-semibold flex items-center gap-2">
                <Sparkles size={15} className="text-[var(--accent)]" /> AI-помощник
              </span>
              <button className="w-7 h-7 rounded-md grid place-items-center hover:bg-[rgba(255,255,255,0.08)]" onClick={() => setAiOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {aiMsgs.map((m, i) => (
                <div
                  key={i}
                  className={`rounded-xl px-3.5 py-2.5 text-[13.5px] leading-relaxed ${m.role === 'user' ? 'nx-bubble-user ml-6' : 'nx-bubble-ai mr-2'}`}
                >
                  {m.role === 'assistant' ? (
                    <div className="nx-md" dangerouslySetInnerHTML={{ __html: mdToHtml(m.content) }} />
                  ) : (
                    <div className="whitespace-pre-wrap">{m.content}</div>
                  )}
                </div>
              ))}
              {aiBusy && (
                <div className="nx-bubble-ai mr-2 rounded-xl px-3.5 py-3 flex gap-1.5">
                  <span className="nx-typing-dot" />
                  <span className="nx-typing-dot" />
                  <span className="nx-typing-dot" />
                </div>
              )}
            </div>
            <div className="p-3 border-t border-[var(--color-line)]">
              <textarea
                className="nx-input h-20 py-2 text-[13.5px]"
                placeholder={active ? `Вопрос по ${active.split('/').pop()}...` : 'Вопрос по коду...'}
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    askAi();
                  }
                }}
              />
              <button className="nx-btn nx-btn-primary w-full mt-2" onClick={askAi} disabled={aiBusy || !aiInput.trim()}>
                <Sparkles size={14} /> Спросить
              </button>
            </div>
          </aside>
        )}
      </div>
    </>
  );
}

function DiagRow({ ok, label, value }: { ok: boolean; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className="w-1.5 h-1.5 rounded-full flex-none"
        style={{ background: ok ? 'var(--color-ok)' : 'var(--warn)' }}
      />
      <span className="text-[var(--color-ink-2)] w-[220px]">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

/* ---------------- tree ---------------- */
function Tree({
  nodes, depth, active, onOpen,
  renaming, renameVal, setRenameVal, onRenameStart, onRenameCommit, onRenameCancel,
  deleting, onDeleteAsk, onDelete, onDeleteCancel,
}: {
  nodes: FileNode[];
  depth: number;
  active: string | null;
  onOpen: (path: string, name: string) => void;
  renaming: string | null;
  renameVal: string;
  setRenameVal: (v: string) => void;
  onRenameStart: (p: string) => void;
  onRenameCommit: (p: string) => void;
  onRenameCancel: () => void;
  deleting: string | null;
  onDeleteAsk: (p: string | null) => void;
  onDelete: (p: string) => void;
  onDeleteCancel: () => void;
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  return (
    <>
      {nodes.map((n) => {
        const isDir = n.type === 'dir';
        const open = !collapsed[n.path];
        const isActive = active === n.path;
        const Icon = iconFor(n.name);

        if (deleting === n.path) {
          return (
            <div key={n.path} className="flex items-center gap-1 px-2 py-1.5 mr-1.5 rounded-lg" style={{ marginLeft: depth * 12, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.35)' }}>
              <span className="text-[12.5px] flex-1 truncate">Удалить «{n.name}»?</span>
              <button className="nx-btn h-6 px-2 text-[11.5px]" style={{ color: 'var(--color-err)' }} onClick={() => onDelete(n.path)}>
                Да
              </button>
              <button className="nx-btn h-6 px-2 text-[11.5px]" onClick={onDeleteCancel}>Нет</button>
            </div>
          );
        }

        if (renaming === n.path) {
          return (
            <div key={n.path} className="flex items-center gap-1 px-1.5 py-1" style={{ marginLeft: depth * 12 }}>
              <input
                autoFocus
                className="nx-input h-7 text-[12.5px] flex-1"
                value={renameVal}
                onChange={(e) => setRenameVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onRenameCommit(n.path);
                  if (e.key === 'Escape') onRenameCancel();
                }}
              />
              <button className="w-6 h-6 rounded grid place-items-center hover:bg-[rgba(255,255,255,0.1)]" onClick={() => onRenameCommit(n.path)}>
                <Check size={13} />
              </button>
            </div>
          );
        }

        return (
          <div key={n.path}>
            <div
              className={`group flex items-center gap-1.5 h-8 pr-1.5 rounded-lg cursor-pointer text-[13.2px] transition-colors ${
                isActive ? 'bg-[rgba(255,138,30,0.13)] text-white' : 'text-[var(--color-ink-2)] hover:bg-[rgba(255,255,255,0.045)]'
              }`}
              style={{ paddingLeft: 8 + depth * 13 }}
              onClick={() => (isDir ? setCollapsed((c) => ({ ...c, [n.path]: !c[n.path] })) : onOpen(n.path, n.name))}
              onDoubleClick={() => onRenameStart(n.path)}
              title={n.path}
            >
              {isDir ? (
                open ? <ChevronDown size={13} className="text-[var(--color-ink-3)] flex-none" /> : <ChevronRight size={13} className="text-[var(--color-ink-3)] flex-none" />
              ) : (
                <span className={`flex-none ${isActive ? 'text-[var(--accent)]' : 'text-[var(--color-ink-3)]'}`}>
                  <Icon size={14} />
                </span>
              )}
              <span className="flex-1 truncate">{n.name}</span>
              {!isDir && (
                <span className="hidden group-hover:flex gap-0.5">
                  <button
                    className="w-6 h-6 rounded grid place-items-center hover:bg-[rgba(255,255,255,0.12)]"
                    title="Переименовать"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRenameStart(n.path);
                    }}
                  >
                    <Pencil size={12} />
                  </button>
                  <button
                    className="w-6 h-6 rounded grid place-items-center text-[var(--color-err)] hover:bg-[rgba(239,68,68,0.15)]"
                    title="Удалить"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteAsk(n.path);
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                </span>
              )}
              {isDir && (
                <span className="hidden group-hover:flex">
                  <button
                    className="w-6 h-6 rounded grid place-items-center text-[var(--color-err)] hover:bg-[rgba(239,68,68,0.15)]"
                    title="Удалить папку"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteAsk(n.path);
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                </span>
              )}
            </div>
            {isDir && open && n.children && (
              <Tree
                nodes={n.children}
                depth={depth + 1}
                active={active}
                onOpen={onOpen}
                renaming={renaming}
                renameVal={renameVal}
                setRenameVal={setRenameVal}
                onRenameStart={onRenameStart}
                onRenameCommit={onRenameCommit}
                onRenameCancel={onRenameCancel}
                deleting={deleting}
                onDeleteAsk={onDeleteAsk}
                onDelete={onDelete}
                onDeleteCancel={onDeleteCancel}
              />
            )}
          </div>
        );
      })}
    </>
  );
}
