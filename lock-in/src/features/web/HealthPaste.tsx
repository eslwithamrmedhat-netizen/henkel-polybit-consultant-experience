import { ClipboardPaste, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Card, Eyebrow, haptic } from '@/components/ui';
import type { ISODate } from '@/domain/dates';
import { parseHealthText, type HealthText } from '@/domain/healthText';
import { useStore } from '@/store/store';

export const SHORTCUT_NAME = 'LOCK IN Sync';

export function applyHealthText(date: ISODate, h: HealthText) {
  const st = useStore.getState();
  const prev = st.devices[date];
  const health = { ...prev?.health };
  if (h.restingHR) health.restingHR = h.restingHR;
  if (h.hrvSDNN) health.hrvSDNN = h.hrvSDNN;
  if (h.bodyMassKg) health.bodyMassKg = h.bodyMassKg;
  if (h.sleepHours) health.sleepHours = h.sleepHours;
  st.mergeDevices('health', [{ date, ...health }]);
  st.setIntegration('health', { enabled: true, lastSync: new Date().toISOString(), error: undefined });
  if (h.recovery || h.hrvRmssd) {
    st.mergeDevices('whoop', [{ date, ...prev?.whoop, ...(h.recovery ? { recovery: h.recovery } : {}), ...(h.hrvRmssd ? { hrvRmssd: h.hrvRmssd } : {}) }]);
    st.setIntegration('whoop', { enabled: true });
  }
}

/** Web/home-screen app: run the Apple Shortcut, come back, paste. */
export function HealthPaste({ date }: { date: ISODate }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    const onVis = () => document.visibilityState === 'visible' && waiting && setMsg('Back from Shortcuts — tap PASTE.');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [waiting]);

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const h = parseHealthText(text);
      if (!h) {
        setMsg('Nothing from LOCK IN Sync on the clipboard yet.');
        return;
      }
      applyHealthText(date, h);
      haptic(14);
      setWaiting(false);
      setMsg(
        `Added: ${[h.restingHR && `RHR ${Math.round(h.restingHR)}`, h.hrvSDNN && `HRV ${Math.round(h.hrvSDNN)}`, h.sleepHours && `sleep ${h.sleepHours} h`, h.bodyMassKg && `${h.bodyMassKg} kg`].filter(Boolean).join(' · ')}`,
      );
    } catch {
      setMsg('Clipboard access was blocked — tap PASTE again and choose “Paste”.');
    }
  };

  return (
    <Card className="p-4">
      <Eyebrow>Apple Health · Garmin</Eyebrow>
      <div className="grid grid-cols-2 gap-2 mt-3">
        <a
          className="btn btn-ghost !h-11 !text-[12px]"
          href={`shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}`}
          onClick={() => {
            setWaiting(true);
            setMsg(null);
          }}
        >
          <Play size={14} /> Run shortcut
        </a>
        <button className="btn btn-primary !h-11 !text-[12px]" onClick={paste}>
          <ClipboardPaste size={14} /> Paste
        </button>
      </div>
      <input
        className="field field-left mt-2 !text-[13px] !font-sans"
        placeholder="…or long-press here → Paste"
        onPaste={(e) => {
          const text = e.clipboardData.getData('text');
          e.preventDefault();
          const h = parseHealthText(text);
          if (!h) return setMsg('That doesn’t look like LOCK IN Sync output.');
          applyHealthText(date, h);
          haptic(14);
          setMsg(`Added: ${[h.restingHR && `RHR ${Math.round(h.restingHR)}`, h.hrvSDNN && `HRV ${Math.round(h.hrvSDNN)}`, h.sleepHours && `sleep ${h.sleepHours} h`, h.bodyMassKg && `${h.bodyMassKg} kg`].filter(Boolean).join(' · ')}`);
        }}
      />
      {msg && <p className="text-[12.5px] text-muted mt-2.5">{msg}</p>}
    </Card>
  );
}

/** Quick WHOOP entry (no API on the web): recovery % and HRV from the WHOOP app. */
export function WhoopQuickEntry({ date }: { date: ISODate }) {
  const day = useStore((s) => s.devices[date]);
  const [rec, setRec] = useState(day?.whoop?.recovery?.toString() ?? '');
  const [hrv, setHrv] = useState(day?.whoop?.hrvRmssd?.toString() ?? '');
  const save = (r: string, h: string) => {
    const recovery = parseFloat(r);
    const hrvRmssd = parseFloat(h);
    if (!Number.isFinite(recovery) && !Number.isFinite(hrvRmssd)) return;
    applyHealthText(date, { recovery: Number.isFinite(recovery) ? recovery : undefined, hrvRmssd: Number.isFinite(hrvRmssd) ? hrvRmssd : undefined });
  };
  return (
    <Card className="p-4">
      <Eyebrow>WHOOP · Optional</Eyebrow>
      <div className="grid grid-cols-2 gap-2 mt-3">
        <label>
          <span className="eyebrow !text-[12px]">Recovery %</span>
          <input className="field mt-1.5" inputMode="numeric" placeholder="—" value={rec} onChange={(e) => setRec(e.target.value)} onBlur={() => save(rec, hrv)} />
        </label>
        <label>
          <span className="eyebrow !text-[12px]">HRV (ms)</span>
          <input className="field mt-1.5" inputMode="numeric" placeholder="—" value={hrv} onChange={(e) => setHrv(e.target.value)} onBlur={() => save(rec, hrv)} />
        </label>
      </div>
    </Card>
  );
}
