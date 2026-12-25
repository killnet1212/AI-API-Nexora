import { useEffect, useState } from 'react';
import { Lock, KeyRound } from 'lucide-react';
import { LogoMark } from '../logo/NexoraLogo';

export async function hashPin(pin: string): Promise<string> {
  const data = new TextEncoder().encode('nexora::' + pin);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function getPinHash(): string | null {
  try {
    return localStorage.getItem('nexora.pin');
  } catch {
    return null;
  }
}

export function clearPin() {
  localStorage.removeItem('nexora.pin');
  sessionStorage.removeItem('nexora.unlocked');
  window.dispatchEvent(new Event('nexora:pin-changed'));
}

export async function setPin(pin: string) {
  const h = await hashPin(pin);
  localStorage.setItem('nexora.pin', h);
  sessionStorage.setItem('nexora.unlocked', '1');
  window.dispatchEvent(new Event('nexora:pin-changed'));
}

/** Fullscreen lock overlay — mounted by AppLayout when a PIN is configured. */
export default function PinLock() {
  const [hash, setHash] = useState(getPinHash());
  const [unlocked, setUnlocked] = useState(sessionStorage.getItem('nexora.unlocked') === '1');
  const [val, setVal] = useState('');
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onChange = () => {
      setHash(getPinHash());
      setUnlocked(sessionStorage.getItem('nexora.unlocked') === '1');
      setVal('');
    };
    window.addEventListener('nexora:pin-changed', onChange);
    return () => window.removeEventListener('nexora:pin-changed', onChange);
  }, []);

  if (!hash || unlocked) return null;

  const submit = async () => {
    if (!val) return;
    setBusy(true);
    const h = await hashPin(val);
    if (h === hash) {
      sessionStorage.setItem('nexora.unlocked', '1');
      setUnlocked(true);
    } else {
      setErr(true);
      setVal('');
      setTimeout(() => setErr(false), 1600);
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-[200] grid place-items-center" style={{ background: '#050506' }}>
      <div className="nx-ambient" aria-hidden />
      <div className="relative w-[360px] nx-card p-7 nx-pop-in text-center" style={{ boxShadow: '0 40px 100px -30px rgba(0,0,0,0.95)' }}>
        <div className="flex justify-center mb-4">
          <LogoMark size={56} />
        </div>
        <div className="text-[17px] font-bold flex items-center justify-center gap-2">
          <Lock size={17} className="text-[var(--accent)]" /> Nexora AI заблокирована
        </div>
        <div className="text-[13px] text-[var(--color-ink-2)] mt-1.5">Введите PIN-код, чтобы продолжить</div>
        <input
          autoFocus
          type="password"
          inputMode="numeric"
          className="nx-input text-center font-mono text-[20px] tracking-[0.5em] mt-5"
          placeholder="••••"
          value={val}
          onChange={(e) => setVal(e.target.value.slice(0, 12))}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          style={err ? { borderColor: 'var(--color-err)', boxShadow: '0 0 0 3px rgba(239,68,68,0.2)' } : undefined}
        />
        <button className="nx-btn nx-btn-primary w-full mt-3.5" onClick={submit} disabled={busy || !val}>
          <KeyRound size={15} /> Разблокировать
        </button>
        {err && <div className="text-[12.5px] text-[var(--color-err)] mt-2.5">Неверный PIN-код</div>}
        <div className="text-[11.5px] text-[var(--color-ink-3)] mt-4 leading-snug">
          PIN хранится как хеш SHA-256 на этом устройстве и не передаётся никуда.
        </div>
      </div>
    </div>
  );
}
