import { lazy, Suspense, type ComponentProps, type ReactNode } from 'react';

/**
 * The Liquid Glass controls (components/liquid-glass, MIT), loaded in their own chunk after the
 * first screen. That code is ~76 KB gzipped, so it stays out of the app's first download.
 * Until it arrives, and on phones without WebGL2, each control shows its plain CSS look.
 */
const LazyLayer = lazy(() => import('./liquid-glass/glass-layer').then((m) => ({ default: m.GlassLayer })));
const LazyTabs = lazy(() => import('./liquid-glass/glass-tabs').then((m) => ({ default: m.GlassTabs })));
const LazyButton = lazy(() => import('./liquid-glass/glass-button').then((m) => ({ default: m.GlassButton })));
const LazySlide = lazy(() => import('./liquid-glass/glass-slide-to-confirm').then((m) => ({ default: m.GlassSlideToConfirm })));

type LayerProps = ComponentProps<typeof LazyLayer>;
type ButtonProps = ComponentProps<typeof LazyButton>;
type SlideProps = ComponentProps<typeof LazySlide>;

/** Glass on a host marked `data-glass-host`; the host's own CSS look stands until it draws. */
export function GlassLayer(props: LayerProps) {
  return (
    <Suspense fallback={null}>
      <LazyLayer {...props} />
    </Suspense>
  );
}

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
    <Suspense fallback={plain}>
      <LazyTabs
        aria-label={label}
        value={value}
        onValueChange={(v) => onValueChange(v as T)}
        options={options}
        size="lg"
        highlightClassName={highlightClassName}
        className={`!flex w-full [&>[role=radio]]:flex-1 [&>[role=radio]]:!text-[15px] ${className ?? ''}`}
      />
    </Suspense>
  );
}

/** A glass button. `fallback` is shown while the glass code loads (default: the same label, plain). */
export function GlassButton({ fallback, ...props }: ButtonProps & { fallback?: ReactNode }) {
  return (
    <Suspense fallback={fallback ?? null}>
      <LazyButton {...props} />
    </Suspense>
  );
}

/** Slide to confirm. `fallback` is shown while the glass code loads. */
export function GlassSlideToConfirm({ fallback, ...props }: SlideProps & { fallback: ReactNode }) {
  return (
    <Suspense fallback={fallback}>
      <LazySlide {...props} />
    </Suspense>
  );
}
