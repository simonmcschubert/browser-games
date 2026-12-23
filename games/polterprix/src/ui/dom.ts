import { keyName } from '../input.ts';
type Kid = Node | string | number | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> | null = null, ...kids: (Kid | Kid[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) e.style.setProperty(a, String(b)); else if (k === 'html') e.innerHTML = v; else e.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : String(v)); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(typeof c === 'object' ? c : String(c)); return e;
}
export const kbd = (c: string) => h('span', { cls: 'kbd' }, keyName(c));
export const time = (t: number) => { if (!Number.isFinite(t) || t <= 0) return '–'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };
export const ord = (n: number) => ['st', 'nd', 'rd'][n - 1] ?? 'th';
/** Text with the off-register print look. */
export const print = (t: string, cls = '') => h('span', { cls: 'print ' + cls, 'data-t': t }, t);
