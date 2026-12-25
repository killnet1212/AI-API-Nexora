import type { CSSProperties, ReactNode, RefObject } from 'react';
import { X } from 'lucide-react';

/**
 * Унифицированная оболочка выпадающей панели.
 * — заголовок + кнопка X (закрытие с анимацией);
 * — позиционирование absolute относительно триггера (не сдвигает layout);
 * — data-pop связывает панель с триггером для внешних кликов;
 * — z-index: панели = 50 (модалки 90, палитра 95, PIN 200) — единой шкалы без гонки.
 */
export default function PopoverPanel({
  id,
  closing,
  panelRef,
  onClose,
  title,
  meta,
  className = '',
  style,
  align = 'right',
  side = 'top',
  width,
  children,
}: {
  id: string;
  closing: boolean;
  panelRef?: RefObject<HTMLDivElement>;
  onClose: () => void;
  title?: ReactNode;
  meta?: ReactNode;
  className?: string;
  style?: CSSProperties;
  align?: 'left' | 'right';
  side?: 'top' | 'bottom';
  width?: number | string;
  children: ReactNode;
}) {
  const pos =
    side === 'top'
      ? { bottom: 'calc(100% + 8px)' }
      : { top: 'calc(100% + 8px)' };
  const horizontal = align === 'right' ? { right: 0 } : { left: 0 };

  return (
    <div
      ref={panelRef}
      data-pop={id}
      role="dialog"
      aria-label={typeof title === 'string' ? title : undefined}
      className={`nx-pop-in nx-card z-50 ${closing ? 'nx-pop-closing' : ''} ${className}`}
      style={{
        position: 'absolute',
        ...pos,
        ...horizontal,
        ...(width !== undefined ? { width } : null),
        boxShadow: '0 24px 60px -20px rgba(0,0,0,0.95)',
        ...style,
      }}
    >
      {(title || meta) && (
        <div className="flex items-center justify-between gap-2 px-3.5 h-10 border-b border-[var(--color-line)] flex-none">
          <span className="text-[13px] font-semibold truncate flex items-center gap-2">{title}</span>
          <span className="flex items-center gap-2 flex-none">
            {meta}
            <button
              className="w-7 h-7 rounded-md grid place-items-center text-[var(--color-ink-3)] hover:text-white hover:bg-[rgba(255,255,255,0.08)] transition-colors"
              onClick={onClose}
              aria-label="Закрыть панель"
              title="Закрыть (Esc)"
            >
              <X size={14} />
            </button>
          </span>
        </div>
      )}
      {children}
    </div>
  );
}
