import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Plus, Trash2, Copy, Play, Check } from 'lucide-react';
import { useLibrary, useUi } from '../../lib/store';

const CATEGORIES = ['Обучение', 'Код', 'Работа с текстом', 'Бизнес', 'Творчество', 'Другое'];

export default function PromptsTab() {
  const nav = useNavigate();
  const { prompts, addPrompt, removePrompt, bumpPrompt } = useLibrary();
  const toast = useUi((s) => s.toast);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [content, setContent] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const submit = () => {
    if (!title.trim() || !content.trim()) return toast('Заполните название и текст', 'error');
    addPrompt({ title: title.trim(), content: content.trim(), category });
    setTitle('');
    setContent('');
    setAdding(false);
    toast('Промпт сохранён', 'ok');
  };

  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      toast('Буфер обмена недоступен', 'error');
    }
  };

  const use = (id: string, text: string) => {
    bumpPrompt(id);
    sessionStorage.setItem('nexora:prefill', text);
    nav('/chat');
  };

  return (
    <div className="nx-fade-in max-w-[980px]">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-[19px] font-bold flex items-center gap-2.5">
            <Sparkles size={19} className="text-[var(--accent)]" /> Промты и мастерская
          </h2>
          <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">
            Ваши сохранённые промпты — вставка в чат в один клик
          </p>
        </div>
        <button className="nx-btn nx-btn-primary" onClick={() => setAdding((v) => !v)}>
          <Plus size={15} /> Новый промпт
        </button>
      </div>

      {adding && (
        <div className="nx-card p-5 mb-4 nx-pop-in space-y-3">
          <div className="grid md:grid-cols-[1fr_200px] gap-3">
            <input className="nx-input" placeholder="Название" value={title} onChange={(e) => setTitle(e.target.value)} />
            <select className="nx-input" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} style={{ background: '#141417' }}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <textarea
            className="nx-input h-28 py-2.5 text-[13.5px]"
            placeholder="Текст промпта..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
          <div className="flex justify-end gap-2.5">
            <button className="nx-btn" onClick={() => setAdding(false)}>Отмена</button>
            <button className="nx-btn nx-btn-primary" onClick={submit}>Сохранить</button>
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {prompts.length === 0 && !adding && (
          <div className="nx-card p-10 text-center text-[13.5px] text-[var(--color-ink-3)] md:col-span-2">
            Промптов пока нет — создайте первый
          </div>
        )}
        {prompts.map((p) => (
          <div key={p.id} className="nx-card nx-card-hover p-4.5 p-5 flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold text-[14.5px] truncate">{p.title}</div>
                <span className="nx-badge bg-[rgba(255,138,30,0.12)] text-[var(--accent)] mt-1.5 inline-flex">
                  {p.category}
                </span>
              </div>
              <button
                className="w-8 h-8 rounded-lg grid place-items-center text-[var(--color-err)] hover:bg-[rgba(239,68,68,0.12)] flex-none"
                onClick={() => {
                  removePrompt(p.id);
                  toast('Промпт удалён', 'ok');
                }}
              >
                <Trash2 size={14} />
              </button>
            </div>
            <div className="text-[13px] text-[var(--color-ink-2)] mt-2.5 leading-snug line-clamp-3 flex-1">{p.content}</div>
            <div className="flex items-center justify-between mt-3.5 pt-3 border-t border-[var(--color-line)]">
              <span className="text-[11.5px] text-[var(--color-ink-3)]">использован {p.uses} раз</span>
              <div className="flex gap-1.5">
                <button className="nx-btn h-8 px-2.5 text-[12.5px]" onClick={() => copy(p.id, p.content)}>
                  {copiedId === p.id ? <Check size={13} className="text-[var(--color-ok)]" /> : <Copy size={13} />}
                </button>
                <button
                  className="nx-btn h-8 px-3 text-[12.5px]"
                  style={{ color: 'var(--accent)', borderColor: 'rgba(255,138,30,0.4)' }}
                  onClick={() => use(p.id, p.content)}
                >
                  <Play size={13} /> В чат
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
