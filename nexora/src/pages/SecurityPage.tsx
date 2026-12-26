import { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck, Download, Upload, Trash2, KeyRound, Terminal, Bot, FilePenLine,
  Lock, FileText, Scale, Cookie, AlertTriangle, CheckCircle2, XCircle, MonitorSmartphone,
} from 'lucide-react';
import { apiGet, apiSend } from '../lib/api';
import { useUi, useChats, useLibrary, useProfile } from '../lib/store';
import { setPin, clearPin, getPinHash } from '../components/security/PinLock';

interface Permissions {
  exec: 'allow' | 'confirm' | 'deny';
  agentExec: 'allow' | 'confirm' | 'deny';
  fsWrite: 'allow' | 'confirm' | 'deny';
}

const PERM_DEFS: { key: keyof Permissions; label: string; desc: string; icon: any }[] = [
  { key: 'exec', label: 'Терминал', desc: 'Выполнение команд в рабочей области', icon: Terminal },
  { key: 'agentExec', label: 'Команды агента', desc: 'Запуск команд из режима команды агента', icon: Bot },
  { key: 'fsWrite', label: 'Запись файлов', desc: 'Создание и изменение файлов проекта', icon: FilePenLine },
];

const PERM_LABELS: Record<string, string> = {
  allow: 'Разрешено',
  confirm: 'С подтверждением',
  deny: 'Запрещено',
};

export default function SecurityPage() {
  const toast = useUi((s) => s.toast);
  const chatsStore = useChats();
  const library = useLibrary();
  const profile = useProfile();

  const [perms, setPerms] = useState<Permissions | null>(null);
  const [keysCount, setKeysCount] = useState<number | null>(null);
  const [hasPin, setHasPin] = useState(!!getPinHash());
  const [pinDraft, setPinDraft] = useState('');
  const fileRef = useState(() => ({ current: null as HTMLInputElement | null }))[0];

  const load = useCallback(() => {
    apiGet<{ permissions: Permissions }>('/api/permissions')
      .then((r) => setPerms(r.permissions))
      .catch(() => undefined);
    apiGet<{ keys: unknown[] }>('/api/keys')
      .then((r) => setKeysCount(r.keys.length))
      .catch(() => setKeysCount(null));
  }, []);

  useEffect(load, [load]);

  const updatePerm = async (key: keyof Permissions, value: string) => {
    if (!perms) return;
    const next = { ...perms, [key]: value } as Permissions;
    setPerms(next);
    try {
      await apiSend('/api/permissions', 'PUT', { permissions: next });
      toast('Разрешение обновлено', 'ok');
    } catch (e: any) {
      toast(e.message, 'error');
      load();
    }
  };

  /* ---------- data export / import / clear ---------- */
  const doExport = async () => {
    try {
      const server = await apiGet('/api/export');
      const payload = {
        ...server,
        local: {
          profile: { name: profile.name, nickname: profile.nickname, accent: profile.accent },
          chats: chatsStore.threads,
          prompts: library.prompts,
          memory: library.memory,
        },
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `nexora-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast('Экспорт сохранён (файл содержит API-ключи — храните безопасно)', 'ok');
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const doImport = async (file?: File) => {
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      await apiSend('/api/import', 'POST', data);
      if (data.local) {
        if (data.local.profile) useProfile.setState(data.local.profile);
        if (Array.isArray(data.local.chats)) useChats.setState({ threads: data.local.chats });
        if (Array.isArray(data.local.prompts)) useLibrary.setState({ prompts: data.local.prompts });
        if (Array.isArray(data.local.memory)) useLibrary.setState({ memory: data.local.memory });
      }
      toast('Данные импортированы', 'ok');
      load();
    } catch (e: any) {
      toast(`Импорт не удался: ${e.message}`, 'error');
    }
  };

  const doClear = async (what: 'server' | 'local' | 'all') => {
    const confirmText =
      what === 'server'
        ? 'Удалить ключи, логи, MCP и провайдеров на сервере?'
        : what === 'local'
          ? 'Удалить чаты, промты, память и профиль в браузере?'
          : 'Удалить ВСЕ данные Nexora (сервер + браузер)? Это необратимо.';
    if (!window.confirm(confirmText)) return;
    try {
      if (what === 'server') await apiSend('/api/clear', 'POST', { all: true });
      if (what === 'local') {
        chatsStore.clearAll();
        useLibrary.setState({ prompts: [], memory: [] });
        localStorage.removeItem('nexora.prices');
      }
      if (what === 'all') {
        await apiSend('/api/clear', 'POST', { all: true });
        chatsStore.clearAll();
        useLibrary.setState({ prompts: [], memory: [] });
        localStorage.removeItem('nexora.prices');
        clearPin();
        setHasPin(false);
      }
      toast('Данные очищены', 'ok');
      load();
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const onSetPin = async () => {
    if (pinDraft.length < 4) return toast('PIN — минимум 4 цифры', 'error');
    await setPin(pinDraft);
    setPinDraft('');
    setHasPin(true);
    toast('PIN-код установлен', 'ok');
  };

  const keyChecks = [
    { ok: true, text: 'Секреты хранятся в data/keys.json на сервере — вне браузера' },
    { ok: true, text: 'В интерфейсе ключи отображаются только в замаскированном виде' },
    { ok: true, text: 'Запросы к провайдерам идут через сервер Nexora (прокси)' },
    { ok: true, text: 'Секреты не попадают в URL, query-строки и клиентские логи' },
    { ok: keysCount !== null, text: keysCount ? `Подключено ключей на сервере: ${keysCount}` : 'Ключи ещё не добавлены' },
  ];

  return (
    <div className="flex-1 overflow-y-auto px-7 pb-10 pt-6">
      <div className="max-w-[980px]">
        <div className="flex items-center gap-3.5 mb-6">
          <span
            className="w-12 h-12 rounded-xl grid place-items-center"
            style={{ background: 'rgba(255,138,30,0.12)', border: '1px solid rgba(255,138,30,0.3)', color: 'var(--accent)' }}
          >
            <ShieldCheck size={24} />
          </span>
          <div>
            <h1 className="text-[30px] font-extrabold tracking-tight leading-none">Центр безопасности</h1>
            <p className="text-[13.5px] text-[var(--color-ink-2)] mt-1.5">
              Конфиденциальность, разрешения, защита ключей и документы
            </p>
          </div>
        </div>

        {/* permissions */}
        <Section title="Разрешения" icon={<Lock size={16} />} sub="Управляют тем, что могут делать терминал и агент">
          <div className="space-y-3">
            {PERM_DEFS.map((d) => (
              <div key={d.key} className="flex items-center gap-4 px-4 py-3.5 rounded-xl border border-[var(--color-line)] bg-[rgba(255,255,255,0.025)]">
                <span
                  className="w-9 h-9 rounded-lg grid place-items-center flex-none"
                  style={{ background: 'rgba(255,138,30,0.12)', color: 'var(--accent)' }}
                >
                  <d.icon size={17} />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-[14px] font-semibold">{d.label}</div>
                  <div className="text-[12.5px] text-[var(--color-ink-2)]">{d.desc}</div>
                </div>
                <div className="flex gap-1.5 flex-none">
                  {(['allow', 'confirm', 'deny'] as const).map((v) => (
                    <button
                      key={v}
                      className={`h-8 px-3 rounded-lg text-[12.5px] font-medium border transition-colors ${
                        perms?.[d.key] === v
                          ? 'bg-[rgba(255,138,30,0.16)] border-[rgba(255,138,30,0.45)] text-white'
                          : 'border-[var(--color-line)] text-[var(--color-ink-2)] hover:bg-[rgba(255,255,255,0.05)]'
                      }`}
                      onClick={() => updatePerm(d.key, v)}
                    >
                      {PERM_LABELS[v]}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Section>

        {/* key protection */}
        <Section title="Защита API-ключей" icon={<KeyRound size={16} />} sub="Как Nexora обращается с вашими секретами">
          <div className="space-y-2.5">
            {keyChecks.map((c) => (
              <div key={c.text} className="flex items-center gap-2.5 text-[13.5px]">
                {c.ok ? <CheckCircle2 size={16} className="text-[var(--color-ok)] flex-none" /> : <XCircle size={16} className="text-[var(--color-err)] flex-none" />}
                <span className="text-[var(--color-ink-2)]">{c.text}</span>
              </div>
            ))}
          </div>
        </Section>

        {/* account lock */}
        <Section title="Безопасность аккаунта" icon={<MonitorSmartphone size={16} />} sub="Блокировка интерфейса PIN-кодом на этом устройстве">
          {hasPin ? (
            <div className="flex items-center gap-4">
              <div className="flex-1 text-[13.5px] text-[var(--color-ink-2)]">
                PIN-код установлен. При каждом открытии Nexora потребуется разблокировка.
              </div>
              <button
                className="nx-btn"
                onClick={() => {
                  clearPin();
                  setHasPin(false);
                  toast('PIN-код удалён', 'ok');
                }}
              >
                <Trash2 size={14} /> Удалить PIN
              </button>
            </div>
          ) : (
            <div className="flex items-end gap-3">
              <label className="flex-1">
                <span className="block text-[12.5px] text-[var(--color-ink-2)] mb-1.5">Новый PIN (минимум 4 цифры)</span>
                <input
                  className="nx-input font-mono tracking-[0.3em]"
                  type="password"
                  inputMode="numeric"
                  placeholder="••••"
                  value={pinDraft}
                  onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 12))}
                />
              </label>
              <button className="nx-btn nx-btn-primary" onClick={onSetPin}>
                <Lock size={15} /> Установить PIN
              </button>
            </div>
          )}
        </Section>

        {/* data */}
        <Section title="Управление данными" icon={<Trash2 size={16} />} sub="Экспорт, импорт и удаление — локально и на сервере">
          <div className="grid md:grid-cols-3 gap-3">
            <button className="nx-card nx-card-hover p-4 text-left" onClick={doExport}>
              <Download size={18} className="text-[var(--accent)]" />
              <div className="font-semibold text-[14px] mt-2.5">Экспорт</div>
              <div className="text-[12.5px] text-[var(--color-ink-2)] mt-1">Все данные одним JSON-файлом</div>
            </button>
            <button className="nx-card nx-card-hover p-4 text-left" onClick={() => (document.getElementById('nexora-import') as HTMLInputElement)?.click()}>
              <Upload size={18} className="text-[var(--accent)]" />
              <div className="font-semibold text-[14px] mt-2.5">Импорт</div>
              <div className="text-[12.5px] text-[var(--color-ink-2)] mt-1">Восстановление из экспорта</div>
            </button>
            <div className="nx-card p-4 flex flex-col">
              <div className="flex gap-3">
                <button className="nx-btn flex-1 h-8 text-[12.5px]" onClick={() => doClear('server')}>
                  Очистить сервер
                </button>
                <button className="nx-btn flex-1 h-8 text-[12.5px]" onClick={() => doClear('local')}>
                  Очистить браузер
                </button>
              </div>
              <button
                className="nx-btn mt-2.5 h-9 text-[13px]"
                style={{ color: 'var(--color-err)', borderColor: 'rgba(239,68,68,0.4)' }}
                onClick={() => doClear('all')}
              >
                <AlertTriangle size={14} /> Удалить всё
              </button>
            </div>
          </div>
          <input
            id="nexora-import"
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => doImport(e.target.files?.[0])}
          />
        </Section>

        {/* documents */}
        <Section title="Документы" icon={<FileText size={16} />} sub="Политика, условия и лицензии">
          <div className="space-y-3">
            <Doc
              title="Политика конфиденциальности"
              body={
                'Nexora AI работает локально: профиль, чаты, промты и память хранятся в вашем браузере, а API-ключи, логи и файлы проекта — на вашем компьютере в папке проекта. ' +
                'Приложение не отправляет персональные данные в облако Nexora, потому что облака Nexora нет: внешними сторонами являются только те API-провайдеры, которым вы сами отправляете запросы через свой ключ. ' +
                'Новости AI загружаются с публичных RSS-лент. Экспорт содержит секреты — храните файл экспорта так же бережно, как пароли.'
              }
            />
            <Doc
              title="Условия использования"
              body={
                'Вы используете Nexora AI на свой риск и отвечаете за соблюдение правил API-провайдеров и лицензий используемых моделей. ' +
                'Запуск команд и агентных сценариев выполняется только по вашему подтверждению либо в соответствии с настройками разрешений. ' +
                'Разработчик не несёт ответственности за содержание ответов моделей и за ущерб, причинённый их применением.'
              }
            />
            <Doc
              title="Лицензии"
              body={''}
              list={[
                'React, React DOM — MIT',
                'Vite, TypeScript — MIT',
                'Express — MIT',
                'Tailwind CSS — MIT',
                'CodeMirror 6 — MIT',
                'Lucide icons — ISC',
                'Zustand — MIT',
                'react-router-dom — MIT',
                'Inter Variable (шрифт) — OFL 1.1',
              ]}
            />
          </div>
        </Section>
      </div>
    </div>
  );
}

function Section({ title, sub, icon, children }: { title: string; sub: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="nx-card p-5 mb-5 nx-fade-in">
      <div className="flex items-center gap-2.5 mb-1">
        <span className="text-[var(--accent)]">{icon}</span>
        <h2 className="text-[16px] font-bold">{title}</h2>
      </div>
      <div className="text-[13px] text-[var(--color-ink-2)] mb-4">{sub}</div>
      {children}
    </div>
  );
}

function Doc({ title, body, list }: { title: string; body: string; list?: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-[var(--color-line)] overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-4 h-12 text-left hover:bg-[rgba(255,255,255,0.03)]"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="text-[14px] font-semibold flex items-center gap-2.5">
          <Scale size={15} className="text-[var(--color-ink-3)]" /> {title}
        </span>
        <span className="text-[12.5px] text-[var(--color-ink-3)]">{open ? 'Свернуть' : 'Читать'}</span>
      </button>
      {open && (
        <div className="px-4 pb-4 text-[13.5px] text-[var(--color-ink-2)] leading-relaxed nx-fade-in">
          {body && <p>{body}</p>}
          {list && (
            <ul className="mt-2 space-y-1.5">
              {list.map((l) => (
                <li key={l} className="flex items-center gap-2">
                  <Cookie size={12} className="text-[var(--color-ink-3)] flex-none" /> {l}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
