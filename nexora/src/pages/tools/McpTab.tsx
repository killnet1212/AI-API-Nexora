import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, PlugZap, RefreshCw, Server } from 'lucide-react';
import { apiGet, apiSend } from '../../lib/api';
import { useUi } from '../../lib/store';
import type { McpServer } from '../../lib/types';

export default function McpTab() {
  const toast = useUi((s) => s.toast);
  const [rows, setRows] = useState<McpServer[]>([]);
  const [name, setName] = useState('');
  const [transport, setTransport] = useState<'http' | 'stdio'>('http');
  const [url, setUrl] = useState('');
  const [command, setCommand] = useState('');
  const [testing, setTesting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    apiGet<{ rows: McpServer[] }>('/api/mcp').then((r) => setRows(r.rows)).catch(() => undefined);
  }, []);
  useEffect(() => load(), [load]);

  const add = async () => {
    if (!name.trim()) return toast('Укажите название сервера', 'error');
    setBusy(true);
    try {
      await apiSend('/api/mcp', 'POST', { name, transport, url: url || undefined, command: command || undefined });
      setName('');
      setUrl('');
      setCommand('');
      toast('MCP-сервер добавлен', 'ok');
      load();
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const test = async (id: string) => {
    setTesting(id);
    try {
      const r = await apiSend<{ row: McpServer }>(`/api/mcp/${id}/test`, 'POST');
      toast(r.row.status === 'up' ? `«${r.row.name}» — доступен` : `«${r.row.name}» — ${r.row.error || 'недоступен'}`, r.row.status === 'up' ? 'ok' : 'error');
      load();
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setTesting(null);
    }
  };

  return (
    <div className="nx-fade-in max-w-[980px]">
      <div className="nx-card p-5 mb-5">
        <div className="text-[15px] font-bold mb-1 flex items-center gap-2">
          <Server size={16} className="text-[var(--accent)]" /> Добавить MCP-сервер
        </div>
        <div className="text-[13px] text-[var(--color-ink-2)] mb-4">
          Model Context Protocol — внешние инструменты, к которым подключается Nexora. Проверка подключения выполняется
          реальным запросом.
        </div>
        <div className="grid md:grid-cols-[1fr_170px] gap-3 mb-3">
          <input className="nx-input" placeholder="Название (например: Files MCP)" value={name} onChange={(e) => setName(e.target.value)} />
          <select className="nx-input" value={transport} onChange={(e) => setTransport(e.target.value as any)}>
            <option value="http" style={{ background: '#141417' }}>HTTP (SSE)</option>
            <option value="stdio" style={{ background: '#141417' }}>stdio (команда)</option>
          </select>
        </div>
        {transport === 'http' ? (
          <input className="nx-input font-mono text-[13px]" placeholder="https://example.com/mcp" value={url} onChange={(e) => setUrl(e.target.value)} />
        ) : (
          <input className="nx-input font-mono text-[13px]" placeholder="npx -y @modelcontextprotocol/server-filesystem ." value={command} onChange={(e) => setCommand(e.target.value)} />
        )}
        <button className="nx-btn nx-btn-primary mt-3" onClick={add} disabled={busy}>
          <Plus size={15} /> Добавить
        </button>
      </div>

      <div className="space-y-3">
        {rows.length === 0 && (
          <div className="nx-card p-10 text-center text-[13.5px] text-[var(--color-ink-3)]">
            Серверов пока нет. Добавьте первый MCP-сервер выше.
          </div>
        )}
        {rows.map((r) => (
          <div key={r.id} className="nx-card p-4 flex items-center gap-4">
            <span
              className="w-2 h-2 rounded-full flex-none"
              style={{
                background: r.status === 'up' ? 'var(--color-ok)' : r.status === 'down' ? 'var(--color-err)' : '#71717a',
                boxShadow: r.status === 'up' ? '0 0 8px rgba(34,197,94,0.8)' : undefined,
              }}
            />
            <div className="min-w-0 flex-1">
              <div className="text-[14.5px] font-semibold truncate">{r.name}</div>
              <div className="text-[12.5px] text-[var(--color-ink-3)] font-mono truncate">
                {r.transport === 'http' ? r.url : r.command}
              </div>
              {r.error && <div className="text-[12px] text-[#fca5a5] mt-0.5">{r.error}</div>}
            </div>
            <span className="nx-badge bg-[rgba(255,255,255,0.07)] text-[var(--color-ink-2)]">{r.transport}</span>
            <button className="nx-btn h-9" onClick={() => test(r.id)} disabled={testing === r.id}>
              {testing === r.id ? <RefreshCw size={14} className="animate-spin" /> : <PlugZap size={14} />}
              Проверить
            </button>
            <button
              className="w-9 h-9 rounded-lg grid place-items-center text-[var(--color-err)] hover:bg-[rgba(239,68,68,0.12)]"
              onClick={async () => {
                await apiSend(`/api/mcp/${r.id}`, 'DELETE');
                toast('Сервер удалён', 'ok');
                load();
              }}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
