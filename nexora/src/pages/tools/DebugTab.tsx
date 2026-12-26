import { useCallback, useEffect, useState } from 'react';
import { Bug, Play, RefreshCw, CheckCircle2, XCircle, AlertTriangle, FolderTree, GitBranch, Cpu, Link2 } from 'lucide-react';
import { apiGet, apiSend } from '../../lib/api';
import { useUi } from '../../lib/store';

interface DiagResult {
  id: string;
  label: string;
  icon: React.ReactNode;
  status: 'ok' | 'warn' | 'error' | 'idle';
  detail: string;
  output?: string;
}

export default function DebugTab() {
  const toast = useUi((s) => s.toast);
  const [results, setResults] = useState<Record<string, DiagResult>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmCmd, setConfirmCmd] = useState<string | null>(null);

  const run = useCallback(async (id: string) => {
    setBusy(id);
    try {
      if (id === 'structure') {
        const r = await apiGet<{ tree: any[] }>('/api/fs/tree');
        const flat: string[] = [];
        const walkNodes = (nodes: any[]) => {
          for (const n of nodes) {
            flat.push(n.path);
            if (n.children) walkNodes(n.children);
          }
        };
        walkNodes(r.tree);
        const has = (p: string) => flat.some((f) => f === p || f.startsWith(p + '/'));
        const files = flat.filter((f) => !f.endsWith('/'));
        const important = ['package.json', 'index.html', 'src', 'README.md'];
        const missing = important.filter((i) => !has(i));
        setResults((prev) => ({
          ...prev,
          structure: {
            id,
            label: 'Структура проекта',
            icon: <FolderTree size={17} />,
            status: missing.length ? 'warn' : 'ok',
            detail: `Файлов и папок: ${flat.length}. ${missing.length ? `Не найдено: ${missing.join(', ')}` : 'Ключевые файлы на месте.'}`,
            output: flat.slice(0, 40).join('\n'),
          },
        }));
      } else if (id === 'git') {
        const r = await apiSend<{ stdout: string; stderr: string; code: number }>('/api/exec', 'POST', {
          cmd: 'git rev-parse --is-inside-work-tree 2>/dev/null && git status --porcelain=v1 -b || echo NO_GIT',
        });
        const out = (r.stdout || r.stderr || '').trim();
        const isGit = out.includes('true');
        setResults((prev) => ({
          ...prev,
          git: {
            id,
            label: 'Git',
            icon: <GitBranch size={17} />,
            status: !isGit ? 'warn' : r.code === 0 ? 'ok' : 'warn',
            detail: isGit ? 'Репозиторий обнаружен в рабочей области.' : 'Git-репозиторий не инициализирован (git init).',
            output: out.slice(0, 3000),
          },
        }));
      } else if (id === 'env') {
        const r = await apiSend<{ stdout: string; stderr: string }>('/api/exec', 'POST', {
          cmd: 'node -v && npm -v && (git --version 2>/dev/null || echo "git: не установлен")',
        });
        setResults((prev) => ({
          ...prev,
          env: {
            id,
            label: 'Окружение',
            icon: <Cpu size={17} />,
            status: 'ok',
            detail: 'Версии инструментов рабочей области',
            output: (r.stdout || r.stderr).trim(),
          },
        }));
      } else if (id === 'connectivity') {
        const h = await apiGet<{ ok: boolean; keys: number; providersConnected: number; version: string }>('/api/health');
        const k = await apiGet<{ keys: { status: string; providerId: string; error?: string }[] }>('/api/keys');
        const bad = k.keys.filter((x) => x.status === 'error');
        setResults((prev) => ({
          ...prev,
          connectivity: {
            id,
            label: 'Подключения',
            icon: <Link2 size={17} />,
            status: !h.ok ? 'error' : bad.length ? 'warn' : 'ok',
            detail: h.ok
              ? `Сервер v${h.version}. Ключей: ${h.keys}, провайдеров: ${h.providersConnected}.` +
                (bad.length ? ` Ошибок: ${bad.length} (${bad[0].error || ''})` : ' Все ключи отвечают.')
              : 'Сервер недоступен.',
          },
        }));
      }
    } catch (e: any) {
      setResults((prev) => ({
        ...prev,
        [id]: {
          id,
          label: id,
          icon: <XCircle size={17} />,
          status: 'error',
          detail: e.message || 'Ошибка диагностики',
        },
      }));
      toast(e.message || 'Ошибка диагностики', 'error');
    } finally {
      setBusy(null);
      setConfirmCmd(null);
    }
  }, [toast]);

  const diagnostics: { id: string; label: string; desc: string; icon: React.ReactNode; needsConfirm?: string }[] = [
    { id: 'structure', label: 'Проверить структуру проекта', desc: 'Дерево файлов рабочей области и ключевые файлы', icon: <FolderTree size={17} /> },
    { id: 'connectivity', label: 'Проверить подключения', desc: 'Состояние сервера и API-ключей', icon: <Link2 size={17} /> },
    { id: 'git', label: 'Git-статус', desc: 'Команда git status в рабочей области', icon: <GitBranch size={17} />, needsConfirm: 'git status --porcelain=v1 -b' },
    { id: 'env', label: 'Версии окружения', desc: 'node, npm, git', icon: <Cpu size={17} />, needsConfirm: 'node -v && npm -v' },
  ];

  useEffect(() => {
    run('connectivity');
  }, [run]);

  const statusIcon = (s: DiagResult['status']) =>
    s === 'ok' ? <CheckCircle2 size={15} className="text-[var(--color-ok)]" /> :
    s === 'warn' ? <AlertTriangle size={15} className="text-[var(--warn)]" /> :
    s === 'error' ? <XCircle size={15} className="text-[var(--color-err)]" /> : null;

  return (
    <div className="nx-fade-in max-w-[900px]">
      <div className="mb-4">
        <h2 className="text-[19px] font-bold flex items-center gap-2.5">
          <Bug size={19} className="text-[var(--accent)]" /> Отладка проектов
        </h2>
        <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">
          Диагностика файлов, зависимостей, Git и подключений. Команды выполняются только по вашему подтверждению.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-4 mb-5">
        {diagnostics.map((d) => (
          <div key={d.id} className="nx-card p-5">
            <div className="flex items-start gap-3.5">
              <span
                className="w-10 h-10 rounded-xl grid place-items-center flex-none"
                style={{ background: 'rgba(255,138,30,0.12)', border: '1px solid rgba(255,138,30,0.28)', color: 'var(--accent)' }}
              >
                {d.icon}
              </span>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-[14.5px]">{d.label}</div>
                <div className="text-[12.5px] text-[var(--color-ink-2)] mt-0.5">{d.desc}</div>
              </div>
              <button
                className="nx-btn h-9 flex-none"
                disabled={busy === d.id}
                onClick={() => (d.needsConfirm ? setConfirmCmd(d.needsConfirm) : run(d.id))}
              >
                {busy === d.id ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />}
                Запустить
              </button>
            </div>
            {results[d.id] && (
              <div className="mt-3.5 pt-3.5 border-t border-[var(--color-line)] nx-fade-in">
                <div className="flex items-center gap-2 text-[13px]">
                  {statusIcon(results[d.id].status)}
                  <span>{results[d.id].detail}</span>
                </div>
                {results[d.id].output && (
                  <pre className="mt-2.5 p-3 rounded-xl bg-[#0b0b0e] border border-[var(--color-line)] text-[12px] overflow-x-auto max-h-52 whitespace-pre-wrap font-mono text-[var(--color-ink-2)]">
                    {results[d.id].output}
                  </pre>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {confirmCmd && (
        <div className="nx-card p-5 nx-pop-in" style={{ border: '1px solid rgba(245,158,11,0.45)' }}>
          <div className="flex items-start gap-3">
            <AlertTriangle size={18} className="text-[var(--warn)] flex-none mt-0.5" />
            <div className="flex-1">
              <div className="font-semibold text-[14.5px]">Подтвердите выполнение команды</div>
              <code className="block mt-2 px-3 py-2 rounded-lg bg-[#0b0b0e] border border-[var(--color-line)] font-mono text-[12.5px]">
                {confirmCmd}
              </code>
              <div className="text-[12.5px] text-[var(--color-ink-3)] mt-2">
                Рабочая область: workspace/. Разрешение «Терминал» в Центре безопасности: активно.
              </div>
              <div className="flex gap-2.5 mt-3.5">
                <button className="nx-btn" onClick={() => setConfirmCmd(null)}>Отмена</button>
                <button
                  className="nx-btn nx-btn-primary"
                  onClick={() => {
                    const id = diagnostics.find((d) => d.needsConfirm === confirmCmd)?.id || 'git';
                    run(id);
                  }}
                >
                  Выполнить
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
