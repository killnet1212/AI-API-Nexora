import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useUi } from '../../lib/store';

export default function Toasts() {
  const { toasts, dropToast } = useUi();
  if (!toasts.length) return null;
  return (
    <div className="fixed bottom-5 right-5 z-[120] flex flex-col gap-2 items-end">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="nx-pop-in nx-card px-4 py-3 flex items-center gap-2.5 text-[13px] max-w-[380px]"
          style={{ boxShadow: '0 20px 50px -20px rgba(0,0,0,0.9)' }}
        >
          {t.kind === 'ok' && <CheckCircle2 size={16} className="text-[var(--color-ok)] flex-none" />}
          {t.kind === 'error' && <AlertCircle size={16} className="text-[var(--color-err)] flex-none" />}
          {t.kind === 'info' && <Info size={16} className="text-[var(--accent)] flex-none" />}
          <span className="flex-1">{t.text}</span>
          <button className="text-[var(--color-ink-3)] hover:text-white" onClick={() => dropToast(t.id)}>
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
