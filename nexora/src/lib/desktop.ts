/**
 * Desktop-app bridge.
 * In the Electron build (preload), URLs are opened by the main process via
 * shell.openExternal — the same behaviour as window.open in a browser.
 * In the browser, falls back to a new browser tab.
 */
export function openExternal(url: string): boolean {
  try {
    const w = window as any;
    if (typeof w.nexora?.openExternal === 'function') {
      w.nexora.openExternal(url);
      return true;
    }
  } catch {
    /* fall through to window.open */
  }
  try {
    window.open(url, '_blank', 'noopener');
    return true;
  } catch {
    return false;
  }
}
