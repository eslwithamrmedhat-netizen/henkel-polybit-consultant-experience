import * as R from 'react/jsx-dev-runtime';
import { caseProps } from './transform';

export type { JSX } from 'react/jsx-dev-runtime';
export const Fragment = R.Fragment;
export const jsxDEV: typeof R.jsxDEV = (type, props, key, isStatic, source, self) =>
  R.jsxDEV(type, caseProps(type, props as never) as never, key, isStatic, source, self);
