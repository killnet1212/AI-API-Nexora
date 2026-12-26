import { useEffect, useRef, useState } from 'react';
import { Copy, ClipboardPaste, TextSelect, Link2, RefreshCw } from 'lucide-react';
import { useUi } from '../../lib/store';

interface CtxState {
  x: number;
  y: number;
  canCopy: boolean;
}

/**
 * Глобальное контекстное меню для фона приложения (ПК).
 * Копировать / Вставить / Выбрать всё / Копировать ссылку / Обновить.
 * Не перехватывает события внутри полей ввода и редактора.
 */
export default function ContextMenu() {
  const [pos, setPos] = useState<CtxState | null>(null);
  const toast = useUi((s) => s.toast);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = () => setPos(null);

  useEffect(() => {
    const onContext = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (
        t &&
        (t.closest('input, textarea, select, [contenteditable="true"], .cm-editor, .cm-content') ||
          t.closest('[data-no-ctx]'))
      ) {
        return; // нормальное меню в полях ввода
      }
      e.preventDefault();
      const selection = window.getSelection()?.toString().trim() ?? '';
      setPos({
        x: Math.min(e.clientX, window.innerWidth - 240),
        y: Math.min(e.clientY, window.innerHeight - 260),
        canCopy: selection.length > 0,
      });
    };
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    const onScroll = () => close();
    const onResize = () => close();
    document.addEventListener('contextmenu', onContext);
    document.addEventListener('pointerdown', onClick, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('contextmenu', onContext);
      document.removeEventListener('pointerdown', onClick, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  if (!pos) return null;

  const copySelection = () => {
    const text = window.getSelection()?.toString() ?? '';
    if (!text) return;
    navigator.clipboard.writeText(text).then(
      () => toast('Скопировано', 'ok'),
      () => toast('Не удалось скопировать', 'error'),
    );
    close();
  };
  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) {
        toast('Буфер обмена пуст', 'info');
        return;
      }
      // Вставить в выделенный элемент — если не удалось, предупредить.
      const el = document.getSelection()?.anchorNode;
      if (el && (el.nodeType === 3 || el.nodeType === 1)) {
        navigator.clipboard.writeText(text).then(() => toast('Текст в буфере — вставьте Ctrl+V', 'info'));
      } else {
        toast('Активируйте поле ввода, затем вставьте Ctrl+V', 'info');
      }
    } catch {
      toast('Браузер не дал доступ к буферу обмена — вставьте Ctrl+V', 'info');
    }
    close();
  };
  const selectAll = () => {
    const sel = window.getSelection();
    if (!sel) return;
    sel.selectAllChildren(document.getElementById('root') ?? document.body);
    close();
  };
  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href).then(
      () => toast('Ссылка скопирована', 'ok'),
      () => toast('Не удалось скопировать ссылку', 'error'),
    );
    close();
  };
  const reload = () => {
    close();
    window.location.reload();
  };

  return (
    <div
      ref={menuRef}
      className="nx-ctx"
      role="menu"
      style={{ left: pos.x, top: pos.y }}
      data-no-ctx
    >
      <button className="nx-ctx-item" role="menuitem" disabled={!pos.canCopy} onClick={copySelection}>
        <Copy size={15} /> Копировать
      </button>
      <button className="nx-ctx-item" role="menuitem" onClick={paste}>
        <ClipboardPaste size={15} /> Вставить
      </button>
      <button className="nx-ctx-item" role="menuitem" onClick={selectAll}>
        <TextSelect size={15} /> Выбрать всё
      </button>
      <div className="nx-ctx-sep" role="separator" />
      <button className="nx-ctx-item" role="menuitem" onClick={copyLink}>
        <Link2 size={15} /> Копировать ссылку
      </button>
      <button className="nx-ctx-item" role="menuitem" onClick={reload}>
        <RefreshCw size={15} /> Обновить
      </button>
    </div>
  );
}
