import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

export default function Modal({
  open,
  onClose,
  title,
  children,
  width = 560,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  width?: number;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[3px]" />
      <div
        className="relative nx-pop-in nx-card w-full flex flex-col max-h-[88vh]"
        style={{ maxWidth: width, boxShadow: '0 40px 90px -30px rgba(0,0,0,0.9)' }}
      >
        {title !== undefined && (
          <div className="flex items-center justify-between px-5 h-14 border-b border-[var(--color-line)] flex-none">
            <div className="font-semibold text-[15px]">{title}</div>
            <button className="nx-icon-btn" onClick={onClose} aria-label="Закрыть">
              <X size={18} />
            </button>
          </div>
        )}
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
