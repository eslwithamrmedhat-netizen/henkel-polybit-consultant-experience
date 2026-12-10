import { Fragment } from 'react';
import { sentence } from '@/components/case';

/**
 * Every text child of a DOM element goes through sentence case on its way to the screen,
 * so ALL-CAPS program data, AI output and saved labels read the same as the rest of the UI.
 * Opt out with data-raw on the element (user-written text, code).
 */
const SKIP = new Set(['style', 'script', 'textarea', 'code', 'pre', 'input']);
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'] as const;

function children(c: unknown): unknown {
  if (typeof c === 'string') return sentence(c);
  if (Array.isArray(c)) {
    let changed = false;
    const out = c.map((x) => {
      if (typeof x !== 'string') return x;
      const s = sentence(x);
      if (s !== x) changed = true;
      return s;
    });
    return changed ? out : c;
  }
  return c;
}

export function caseProps(type: unknown, props: Record<string, unknown> | null | undefined) {
  if (!props || props['data-raw'] !== undefined) return props;
  if (typeof type === 'string' && SKIP.has(type)) return props;
  // Library components (motion.div, Link) render their children outside this runtime, so
  // their string children are cased here. Attributes are only touched on DOM elements.
  if (typeof type !== 'string' && type !== Fragment && typeof props.children !== 'string' && !Array.isArray(props.children)) return props;
  let out = props;
  const c = children(props.children);
  if (c !== props.children) out = { ...props, children: c };
  if (typeof type === 'string') {
    for (const a of ATTRS) {
      const v = props[a];
      if (typeof v !== 'string') continue;
      const s = sentence(v);
      if (s === v) continue;
      if (out === props) out = { ...props };
      out[a] = s;
    }
  }
  return out;
}
