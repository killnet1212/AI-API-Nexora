import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FolderOpen,
  FileText,
  FileCode2,
  FileJson,
  FileType2,
  ArrowUpRight,
  RefreshCw,
  Clock,
} from 'lucide-react';
import { apiGet } from '../lib/api';
import { timeAgo } from '../components/layout/TopBarActions';

interface RecentRow {
  name: string;
  path: string;
  mtime: number;
}

function iconFor(name: string) {
  const n = name.toLowerCase();
  if (/\.(js|jsx|ts|tsx|py|css|html|vue|go|rs|java)$/i.test(n)) return FileCode2;
  if (/\.json$/i.test(n)) return FileJson;
  if (/\.(md|txt|log)$/i.test(n)) return FileType2;
  return FileText;
}

/** Файлы — недавние документы рабочей области с быстрым переходом в Code Studio. */
export default function FilesPage() {
  const nav = useNavigate();
  const [rows, setRows] = useState<RecentRow[] | null>(null);
  const [err, setErr] = useState('');

  const load = () => {
    setErr('');
    apiGet<{ rows: RecentRow[] }>('/api/fs/recent')
      .then((r) => setRows(r.rows || []))
      .catch((e) => {
        setErr(e.message || 'Не удалось получить список файлов');
        setRows([]);
      });
  };

  useEffect(() => {
    load();
  }, []);

  const openInCode = (r: RecentRow) => {
    try {
      sessionStorage.setItem('nexora:openFile', r.path);
    } catch {
      /* sessionStorage недоступен */
    }
    nav('/code');
  };

  return (
    <div className="flex-1 overflow-y-auto px-7 pb-10 pt-6">
      <div className="max-w-[980px]">
        <div className="flex items-center gap-3.5 mb-6">
          <span
            className="w-12 h-12 rounded-xl grid place-items-center"
            style={{ background: 'rgba(255,133,0,0.12)', border: '1px solid rgba(255,133,0,0.3)', color: 'var(--accent)' }}
          >
            <FolderOpen size={24} />
          </span>
          <div className="flex-1">
            <h1 className="text-[30px] font-extrabold tracking-tight leading-none">Файлы</h1>
            <p className="text-[13.5px] text-[var(--color-ink-2)] mt-1.5">
              Недавние файлы рабочей области — откройте в Code Studio
            </p>
          </div>
          <button className="nx-btn" onClick={load} title="Обновить список">
            <RefreshCw size={15} className={rows === null ? 'animate-spin' : ''} /> Обновить
          </button>
        </div>

        <div className="nx-card overflow-hidden">
          {rows === null && (
            <div className="p-8 text-center text-[13px] text-[var(--color-ink-3)]">
              <RefreshCw size={18} className="animate-spin mx-auto mb-3 text-[var(--accent)]" />
              Загружаем список файлов…
            </div>
          )}
          {rows !== null && rows.length === 0 && (
            <div className="p-10 text-center">
              <FolderOpen size={30} className="mx-auto mb-3 text-[var(--color-ink-3)]" />
              <div className="text-[14px] font-semibold mb-1">Файлов пока нет</div>
              <div className="text-[13px] text-[var(--color-ink-3)]">
                Создайте файл в Code Studio — он появится здесь.
              </div>
            </div>
          )}
          {rows !== null && rows.length > 0 && (
            <ul>
              {rows.map((r) => {
                const Icon = iconFor(r.name);
                return (
                  <li
                    key={r.path}
                    className="flex items-center gap-3.5 px-4 py-3 border-b border-[var(--color-line)] last:border-0 hover:bg-[#181818] transition-colors group"
                  >
                    <span
                      className="w-9 h-9 rounded-lg grid place-items-center flex-none"
                      style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid var(--color-line)' }}
                    >
                      <Icon size={17} className="text-[var(--color-ink-2)]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-medium truncate text-[var(--color-ink)]">{r.name}</span>
                      <span className="block text-[12px] text-[var(--color-ink-3) truncate font-mono">{r.path}</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-[11.5px] text-[var(--color-ink-3)] flex-none">
                      <Clock size={12} /> {timeAgo(r.mtime)}
                    </span>
                    <button
                      className="nx-btn h-8 px-3 text-[12.5px] flex-none opacity-70 group-hover:opacity-100 transition-opacity"
                      onClick={() => openInCode(r)}
                    >
                      Открыть <ArrowUpRight size={13} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {err && <div className="px-4 py-3 text-[12.5px] text-[var(--color-err)]">{err}</div>}
        </div>
      </div>
    </div>
  );
}
