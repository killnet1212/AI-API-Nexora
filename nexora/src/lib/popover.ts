import { useEffect } from 'react';
import { create } from 'zustand';

/**
 * Единая система выпадающих панелей Nexora.
 *
 * Синглтон: в любой момент открыта максимум одна панель (взаимное исключение).
 * Закрытие: повторный клик по триггеру, клик вне панели и триггера, Escape
 * (с возвратом фокуса на триггер), кнопка X внутри панели.
 * Никаких невидимых overlay — панели позиционируются absolute и не влияют
 * на поток родительских элементов (без скачков интерфейса).
 */

interface PopState {
  /** id открытой панели или null */
  active: string | null;
  /** id панели, которая проигрывает анимацию закрытия */
  closing: string | null;
  /** триггер, которому вернётся фокус после Escape */
  trigger: HTMLElement | null;
  open: (id: string, trigger?: HTMLElement | null) => void;
  close: () => void;
  toggle: (id: string, trigger?: HTMLElement | null) => void;
}

let closeTimer: number | undefined;

/** Отладочный доступ к состоянию панелей (для e2e). */
export function __popState() {
  return usePopoverStore.getState();
}

export const usePopoverStore = create<PopState>()((set, get) => ({
  active: null,
  closing: null,
  trigger: null,
  open: (id, trigger) => {
    window.clearTimeout(closeTimer);
    set({ active: id, closing: null, trigger: trigger ?? get().trigger ?? null });
  },
  close: () => {
    const { active } = get();
    if (!active) return;
    window.clearTimeout(closeTimer);
    set({ closing: active });
    closeTimer = window.setTimeout(() => {
      const t = get().trigger;
      set({ active: null, closing: null, trigger: null });
      // Возврат фокуса — только если триггер ещё в документе
      try {
        if (t && document.contains(t)) t.focus();
      } catch {
        /* элемент мог быть удалён */
      }
    }, 140);
  },
  toggle: (id, trigger) => {
    if (get().active === id) {
      get().close();
    } else {
      get().open(id, trigger);
    }
  },
}));

/** Селект-хук: состояние конкретной панели + обработчики триггера. */
export function usePop(id: string) {
  const isOpen = usePopoverStore((s) => s.active === id);
  const closing = usePopoverStore((s) => s.closing === id);
  const st = usePopoverStore.getState;
  return {
    isOpen,
    closing,
    /** Для data-pop на триггере и панели */
    id,
    open: (el?: HTMLElement | null) => st().open(id, el ?? null),
    close: () => st().close(),
    toggle: (el?: HTMLElement | null) => st().toggle(id, el ?? null),
    /** Готовые пропсы для кнопки-триггера */
    triggerProps: (el?: HTMLElement | null) => ({
      'data-pop': id,
      'aria-expanded': isOpen,
      onClick: () => st().toggle(id, el ?? null),
    }),
  };
}

/**
 * Глобальная логика закрытия — монтируется ОДИН раз в AppLayout.
 * pointerdown (capture): клик вне активной панели и её триггера → закрыть.
 * Escape → закрыть с возвратом фокуса на триггер.
 */
declare global {
  interface Window {
    __nexoraPop?: typeof usePopoverStore;
  }
}
if (typeof window !== 'undefined') {
  window.__nexoraPop = usePopoverStore;
}

export function usePopoverGlobal() {
  const active = usePopoverStore((s) => s.active);
  useEffect(() => {
    if (!active) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (t && typeof t.closest === 'function' && t.closest(`[data-pop="${active}"]`)) return;
      usePopoverStore.getState().close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        usePopoverStore.getState().close();
      }
    };
    document.addEventListener('pointerdown', onDown, true);
    // Escape — bubble phase: обработчики внутри панели (например, переименование)
    // получают событие первыми и могут остановить всплытие
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [active]);
}
