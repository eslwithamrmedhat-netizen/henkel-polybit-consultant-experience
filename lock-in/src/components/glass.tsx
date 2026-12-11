import { Component, lazy, Suspense, type ComponentProps, type ReactNode } from 'react';

/**
 * The Liquid Glass controls (components/liquid-glass, MIT), loaded in their own chunk after the
 * first screen. That code is ~76 KB gzipped, so it stays out of the app's first download.
 * Until it arrives, and on phones without WebGL2, each control shows its plain CSS look.
 * If the chunk fails to load (offline, or a stale cache after an update), the plain look stays.
 */
const LazyTabs = lazy(() => import('./liquid-glass/glass-tabs').then((m) => ({ default: m.GlassTabs })));
const LazyButton = lazy(() => import('./liquid-glass/glass-button').then((m) => ({ default: m.GlassButton })));
const LazySlide = lazy(() => import('./liquid-glass/glass-slide-to-confirm').then((m) => ({ default: m.GlassSlideToConfirm })));

/** Keeps the plain look when the glass chunk fails to load or throws, instead of blanking the screen. */
class Plain extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** The plain look while loading, and for good if loading fails. */
function Load({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return (
    <Plain fallback={fallback}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </Plain>
  );
}

type ButtonProps = ComponentProps<typeof LazyButton>;
type SlideProps = ComponentProps<typeof LazySlide>;

type TabOption<T extends string> = { value: T; label: string };

/** A segmented choice whose selection travels as a glass lens. */
export function GlassTabs<T extends string>({
  options,
  value,
  onValueChange,
  label,
  className,
  highlightClassName,
}: {
  options: TabOption<T>[];
  value: T;
  onValueChange: (v: T) => void;
  label: string;
  className?: string;
  highlightClassName?: string;
}) {
  const plain = (
    <div role="radiogroup" aria-label={label} className={`flex w-full gap-1 rounded-full p-1 bg-black/[0.05] dark:bg-white/[0.08] ${className ?? ''}`}>
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onValueChange(o.value)}
          className={`flex-1 h-10 rounded-full text-[15px] font-semibold ${o.value === value ? `text-ink ${highlightClassName ?? ''}` : 'text-muted'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
  return (
    <Load fallback={plain}>
      <LazyTabs
        aria-label={label}
        value={value}
        onValueChange={(v) => onValueChange(v as T)}
        options={options}
        size="lg"
        highlightClassName={highlightClassName}
        className={`!flex w-full [&>[role=radio]]:flex-1 [&>[role=radio]]:!text-[15px] ${className ?? ''}`}
      />
    </Load>
  );
}

/** A glass button. `fallback` is shown while the glass code loads (default: the same label, plain). */
export function GlassButton({ fallback, ...props }: ButtonProps & { fallback?: ReactNode }) {
  return (
    <Load fallback={fallback ?? null}>
      <LazyButton {...props} />
    </Load>
  );
}

/** Slide to confirm. `fallback` is shown while the glass code loads. */
export function GlassSlideToConfirm({ fallback, ...props }: SlideProps & { fallback: ReactNode }) {
  return (
    <Load fallback={fallback}>
      <LazySlide {...props} />
    </Load>
  );
}
