import { Check, ChevronRight, Plus, Upload } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, cx, Eyebrow, ScreenHeader, Toggle } from '@/components/ui';
import { DEFAULT_COACH_URL } from '@/coach/ai';
import { STYLE_LABEL } from '@/coach/prompt';
import { DEFAULT_PROGRAM_NAME } from '@/program/program';
import { useStore } from '@/store/store';
import { coachMode, MODE_LABEL } from './runner';

export default function CoachLibrary() {
  const nav = useNavigate();
  const programs = useStore((s) => s.customPrograms);
  const activeId = useStore((s) => s.activeProgramId);
  const activate = useStore((s) => s.activateProgram);
  const personal = useStore((s) => !!s.settings.personal);
  const list = Object.values(programs).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="Programs" title="Your programs" />
      <div className="px-4 space-y-3">
        <div className="grid grid-cols-2 gap-2.5">
          <button className="btn btn-primary w-full !h-14" onClick={() => nav('/coach')}>
            <Plus size={18} /> Build with AI
          </button>
          <button className="btn btn-ghost w-full !h-14" onClick={() => nav('/program/upload')}>
            <Upload size={18} /> Upload
          </button>
        </div>

        {(list.length > 0 || personal) && (
          <Card className="divide-y divide-line">
            {list.map((p) => (
              <button key={p.id} onClick={() => nav(`/coach/p/${p.id}`)} className="w-full text-left flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="display-wide text-[13.5px] truncate">{p.plan.blueprint.name.toUpperCase()}</span>
                    {activeId === p.id && <span className="chip !h-5 !text-[12px] !text-go !border-go/40">Active</span>}
                  </div>
                  <div className="eyebrow !text-[12px] mt-1 truncate">
                    {STYLE_LABEL[p.answers.style]} · {p.answers.weeks} wk · {p.answers.days}×/wk · {p.source === 'ai' ? 'Claude' : 'on-device'}
                  </div>
                </div>
                <ChevronRight size={16} className="text-dim shrink-0" />
              </button>
            ))}
            {personal && (
              <div className="flex items-center justify-between gap-3 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="display-wide text-[13.5px]">{DEFAULT_PROGRAM_NAME}</span>
                    {!activeId && <span className="chip !h-5 !text-[12px] !text-go !border-go/40">Active</span>}
                  </div>
                  <div className="eyebrow !text-[12px] mt-1">Your personal build · Block 1 + imported blocks</div>
                </div>
                {activeId ? (
                  <button className="btn btn-quiet shrink-0" onClick={() => activate(null)}>
                    Switch back
                  </button>
                ) : (
                  <Check size={16} className="text-go shrink-0" />
                )}
              </div>
            )}
          </Card>
        )}
        {list.length === 0 && <p className="text-[13px] text-muted px-1">No programs yet. Answer a few questions and the AI coach writes one, or upload the program you already have.</p>}

        <CoachSettingsCard />
      </div>
    </div>
  );
}

function CoachSettingsCard() {
  const coach = useStore((s) => s.coach);
  const setCoach = useStore((s) => s.setCoach);
  const [key, setKey] = useState(coach.apiKey ?? '');
  const [url, setUrl] = useState(coach.serverUrl ?? '');
  const mode = coachMode(coach);
  const dirty = key !== (coach.apiKey ?? '') || url !== (coach.serverUrl ?? '');

  return (
    <Card className="p-4">
      <Eyebrow>Who writes your programs</Eyebrow>
      <div className="display-wide text-[13.5px] mt-1.5 text-accent-hi">{MODE_LABEL[mode.kind]}</div>
      <p className="text-[12.5px] text-muted mt-1.5 leading-relaxed">
        {mode.kind === 'engine'
          ? 'Programs are built on this phone from proven templates. Connect Claude for programs written around your exact answers and prompt.'
          : 'Claude writes each program from your answers and prompt. If it can’t be reached, the on-device coach builds one instead.'}
      </p>

      <div className="mt-4">
        <Toggle on={!!coach.offline} onChange={(v) => setCoach({ offline: v })} label="Always use the on-device coach" />
      </div>

      <label className="block mt-4">
        <Eyebrow className="!text-[12px]">Your Anthropic API key · Optional</Eyebrow>
        <input className="field field-left mt-2 !text-[13px]" type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} placeholder="sk-ant-…" />
      </label>
      <p className="text-[13px] text-dim mt-1.5 leading-relaxed">Stored on this device only, never in backups. Calls go straight from this phone to Anthropic and are billed to your key.</p>

      <label className="block mt-4">
        <Eyebrow className="!text-[12px]">Coach server · Optional</Eyebrow>
        <input
          className="field field-left mt-2 !text-[13px]"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder={DEFAULT_COACH_URL || 'https://your-site.netlify.app/api/coach'}
        />
      </label>

      <button
        className={cx('btn w-full mt-4', dirty ? 'btn-primary' : 'btn-ghost opacity-60')}
        disabled={!dirty}
        onClick={() => setCoach({ apiKey: key.trim() || undefined, serverUrl: url.trim() || undefined })}
      >
        Save
      </button>
      {coach.apiKey && (
        <button
          className="btn btn-quiet w-full mt-2"
          onClick={() => {
            setKey('');
            setCoach({ apiKey: undefined });
          }}
        >
          Remove key
        </button>
      )}
    </Card>
  );
}
