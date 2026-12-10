import * as R from 'react/jsx-runtime';
import { caseProps } from './transform';

export type { JSX } from 'react/jsx-runtime';
export const Fragment = R.Fragment;
export const jsx: typeof R.jsx = (type, props, key) => R.jsx(type, caseProps(type, props as never) as never, key);
export const jsxs: typeof R.jsxs = (type, props, key) => R.jsxs(type, caseProps(type, props as never) as never, key);
