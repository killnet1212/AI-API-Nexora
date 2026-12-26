import { useState } from 'react';
import { Brain, Plus, Trash2, Info } from 'lucide-react';
import { useLibrary, useUi } from '../../lib/store';

export default function MemoryTab() {
  const { memory, addMemory, removeMemory } = useLibrary();
  const toast = useUi((s) => s.toast);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');

  const submit = () => {
    if (!title.trim() || !content.trim()) return toast('Заполните заголовок и содержание', 'error');
    addMemory({ title: title.trim(), content: content.trim() });
    setTitle('');
    setContent('');
    toast('Запись добавлена в память', 'ok');
  };

  return (
    <div className="nx-fade-in max-w-[900px]">
      <div className="mb-4">
        <h2 className="text-[19px] font-bold flex items-center gap-2.5">
          <Brain size={19} className="text-[var(--accent)]" /> Память
        </h2>
        <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">
          Факты о вас и проектах, которые модель учитывает в ответах
        </p>
      </div>

      <div
        className="nx-card p-4 flex items-start gap-3 mb-5 text-[13px]"
        style={{ border: '1px solid rgba(255,138,30,0.3)', background: 'rgba(255,138,30,0.06)' }}
      >
        <Info size={16} className="text-[var(--accent)] flex-none mt-0.5" />
        <span className="text-[var(--color-ink-2)]">
          Записи попадают в контекст чата, когда включён переключатель памяти (иконка базы данных в поле ввода).
          Хранятся локально в браузере.
        </span>
      </div>

      <div className="nx-card p-5 mb-5 space-y-3">
        <input className="nx-input" placeholder="Заголовок (например: Мой стек)" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea
          className="nx-input h-24 py-2.5 text-[13.5px]"
          placeholder="Что важно помнить: факты, предпочтения, контекст проектов..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
        <div className="flex justify-end">
          <button className="nx-btn nx-btn-primary" onClick={submit}>
            <Plus size={15} /> Добавить в память
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {memory.length === 0 && (
          <div className="nx-card p-10 text-center text-[13.5px] text-[var(--color-ink-3)]">
            Память пуста — добавьте первую запись
          </div>
        )}
        {memory.map((m) => (
          <div key={m.id} className="nx-card p-4 flex items-start gap-4">
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-[14.5px]">{m.title}</div>
              <div className="text-[13.5px] text-[var(--color-ink-2)] mt-1 leading-snug whitespace-pre-wrap">{m.content}</div>
              <div className="text-[11.5px] text-[var(--color-ink-3)] mt-2">
                {new Date(m.createdAt).toLocaleString('ru')}
              </div>
            </div>
            <button
              className="w-9 h-9 rounded-lg grid place-items-center text-[var(--color-err)] hover:bg-[rgba(239,68,68,0.12)]"
              onClick={() => {
                removeMemory(m.id);
                toast('Запись удалена', 'ok');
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
