import { Send, Square } from 'lucide-react';

/** Унифицированная кнопка отправки/остановки в композиторах. */
export function SendButton({
  onClick,
  disabled,
  title,
  label,
}: {
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  label?: string;
}) {
  return (
    <button
      className="w-[58px] h-[58px] rounded-[18px] grid place-items-center transition-transform hover:scale-105 active:scale-95 flex-none self-center disabled:opacity-50 disabled:hover:scale-100 disabled:cursor-not-allowed"
      style={{
        background: 'linear-gradient(135deg, #ff9a2e, #ff7a00)',
        color: '#fff',
        boxShadow: '0 10px 26px -10px rgba(255,122,26,0.85)',
      }}
      onClick={onClick}
      disabled={disabled}
      aria-label={label || 'Отправить'}
      title={title}
    >
      <Send size={20} />
    </button>
  );
}

export function StopButton({ onClick, title }: { onClick: () => void; title?: string }) {
  return (
    <button
      className="w-[58px] h-[58px] rounded-[18px] grid place-items-center flex-none self-center border border-[var(--color-line-strong)] bg-[rgba(255,255,255,0.06)] hover:bg-[rgba(255,255,255,0.1)] transition-colors"
      onClick={onClick}
      title={title || 'Остановить'}
      aria-label="Остановить"
    >
      <Square size={16} fill="currentColor" />
    </button>
  );
}
