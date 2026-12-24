type Kid = Node | string | number | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> | null = null, ...kids: (Kid | Kid[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) e.style.setProperty(a, String(b)); else if (k === 'html') e.innerHTML = v; else e.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : String(v)); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(typeof c === 'object' ? c : String(c)); return e;
}
export const img = (src: string, cls = '') => h('img', { src, cls, alt: '', draggable: 'false' });
export const kbd = (t: string) => h('kbd', null, t);
export const clock = (s: number) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
export const stars = (n: number, of = 3) => h('span', { cls: 'stars', 'aria-label': `${n} of ${of} stars` }, Array.from({ length: of }, (_, i) => h('i', { cls: i < n ? 'on' : '' })));
