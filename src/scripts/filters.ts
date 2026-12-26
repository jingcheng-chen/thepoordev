/**
 * Sorts and filters rows in place, and keeps the choices in the page address so a view can be shared.
 * Each row has its values as JSON in data-values: a missing key means we do not know, null means it does not apply.
 */
type Value = number | string | boolean | string[] | null | undefined;
type Row = { el: HTMLElement; values: Record<string, Value>; text: string };
type Control = HTMLInputElement | HTMLSelectElement;

/** true and false are answers; undefined means the row might match, but we do not know. */
function test(control: Control, row: Row): boolean | undefined {
  const wanted = control.value;
  if (control.dataset.test === 'search') return wanted.toLowerCase().split(/\s+/).every((word) => row.text.includes(word));
  const value = row.values[control.name];
  if (value === undefined) return undefined;
  if (value === null) return 'na' in control.dataset;
  if (control.dataset.test === 'min') return (value as number) >= Number(wanted);
  if (control.dataset.test === 'max') return (value as number) <= Number(wanted);
  return Array.isArray(value) ? value.includes(wanted) : String(value) === wanted;
}

const isActive = (control: Control) => (control instanceof HTMLInputElement && control.type === 'checkbox' ? control.checked : control.value.trim() !== '');

function compare(a: Value, b: Value): number {
  if (typeof a === 'string' && typeof b === 'string') return a.localeCompare(b, 'en', { numeric: true });
  return Number(a) - Number(b);
}

export function setUpFilters(form: HTMLFormElement, elements: HTMLElement[], update: (visible: number) => void = () => {}) {
  const rows: Row[] = elements.map((el) => ({
    el,
    values: JSON.parse(el.dataset.values!),
    text: [...(el.matches('[data-search]') ? [el] : el.querySelectorAll('[data-search]'))].map((e) => e.textContent).join(' ').toLowerCase(),
  }));
  const find = <T extends HTMLElement>(selector: string) => form.querySelector<T>(selector);
  const controls = [...form.querySelectorAll<Control>('[data-test]')];
  const sort = find<HTMLSelectElement>('[name=sort]');
  const direction = find<HTMLButtonElement>('[data-direction]');
  const clear = find<HTMLButtonElement>('[data-clear]')!;
  const more = find<HTMLDetailsElement>('.more-filters');
  const gaps = find<HTMLElement>('[data-gaps]')!;
  const headers = [...document.querySelectorAll<HTMLElement>('th[data-sort]')];
  const names = [...controls.map((c) => c.name), 'sort', 'unknown'];

  const choice = () => sort?.selectedOptions[0];
  let descending = false;
  let showUnknown = false;

  /** The address wins over values that the browser remembered from an earlier visit. */
  function read() {
    const params = new URLSearchParams(location.search);
    for (const control of controls) {
      const value = params.get(control.name) ?? '';
      if (control instanceof HTMLInputElement && control.type === 'checkbox') control.checked = value === control.value;
      else control.value = value;
      // A shared link can hold a choice that is no longer offered.
      if (control instanceof HTMLSelectElement && control.selectedIndex < 0) control.value = '';
    }
    const [key, dir] = (params.get('sort') ?? '').split('.');
    if (sort) {
      sort.value = key ?? '';
      if (sort.selectedIndex < 0) sort.selectedIndex = 0;
      descending = (dir ?? choice()!.dataset.dir) === 'desc';
    }
    showUnknown = params.get('unknown') === 'show';
    if (more) more.open = [...more.querySelectorAll<Control>('[data-test]')].some(isActive);
  }

  function write(active: Control[]) {
    const params = new URLSearchParams(location.search);
    for (const name of names) params.delete(name);
    for (const control of active) params.set(control.name, control.value.trim());
    if (sort && !isDefaultOrder()) params.set('sort', `${sort.value}.${descending ? 'desc' : 'asc'}`);
    if (showUnknown) params.set('unknown', 'show');
    const query = params.toString();
    const next = `${location.pathname}${query && `?${query}`}${location.hash}`;
    if (next !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', next);
  }

  const isDefaultOrder = () => !sort || (sort.selectedIndex === 0 && descending === (choice()!.dataset.dir === 'desc'));

  function order() {
    if (!sort || !rows[0]) return;
    const key = sort.value;
    const sorted = [...rows];
    if (!isDefaultOrder()) {
      const missing = (row: Row) => Number(row.values[key] === undefined || row.values[key] === null);
      const soldOut = (row: Row) => Number(row.values.in_stock === false);
      sorted.sort(
        (a, b) =>
          soldOut(a) - soldOut(b) ||
          missing(a) - missing(b) ||
          (missing(a) ? 0 : compare(a.values[key], b.values[key]) * (descending ? -1 : 1)),
      );
    }
    rows[0].el.parentElement!.append(...sorted.map((r) => r.el));
    direction!.textContent = choice()!.dataset[descending ? 'desc' : 'asc']!;
    for (const th of headers) {
      if (th.dataset.sort === key) th.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
      else th.removeAttribute('aria-sort');
    }
    const note = document.querySelector<HTMLElement>('[data-sort-note]');
    if (note) note.hidden = !isDefaultOrder();
  }

  function apply() {
    const active = controls.filter(isActive);
    let visible = 0;
    let unknown = 0;
    for (const row of rows) {
      const results = active.map((control) => test(control, row));
      const maybe = !results.includes(false) && results.includes(undefined);
      if (maybe) unknown++;
      const show = !results.includes(false) && (!maybe || showUnknown);
      row.el.hidden = !show;
      if (show) visible++;
    }
    order();
    find('output')!.textContent = visible === rows.length ? `${rows.length} shown` : `${visible} of ${rows.length} shown`;
    gaps.hidden = unknown === 0;
    const one = unknown === 1;
    gaps.querySelector('span')!.textContent = showUnknown
      ? `${unknown} of these may not match, because we do not have ${one ? 'its' : 'their'} value.`
      : `${unknown} more might match, but we do not have ${one ? 'its' : 'their'} value.`;
    gaps.querySelector('button')!.textContent = showUnknown ? (one ? 'Hide it' : 'Hide them') : one ? 'Show it' : 'Show them';
    clear.hidden = active.length === 0 && isDefaultOrder();
    const inMore = more ? active.filter((c) => more.contains(c)).length : 0;
    const badge = more?.querySelector('summary span');
    if (badge) badge.textContent = inMore ? ` (${inMore})` : '';
    write(active);
    update(visible);
  }

  function sortBy(key: string) {
    if (sort!.value === key) descending = !descending;
    else {
      sort!.value = key;
      descending = choice()!.dataset.dir === 'desc';
    }
    apply();
  }

  for (const th of headers) {
    const button = document.createElement('button');
    button.type = 'button';
    button.append(...th.childNodes);
    button.addEventListener('click', () => sortBy(th.dataset.sort!));
    th.append(button);
  }
  form.addEventListener('input', (e) => {
    if (e.target === sort) descending = choice()!.dataset.dir === 'desc';
    apply();
  });
  form.addEventListener('submit', (e) => e.preventDefault());
  direction?.addEventListener('click', () => { descending = !descending; apply(); });
  gaps.querySelector('button')!.addEventListener('click', () => { showUnknown = !showUnknown; apply(); });
  clear.addEventListener('click', () => {
    for (const control of controls) {
      if (control instanceof HTMLInputElement && control.type === 'checkbox') control.checked = false;
      else control.value = '';
    }
    if (sort) { sort.selectedIndex = 0; descending = choice()!.dataset.dir === 'desc'; }
    showUnknown = false;
    apply();
    find<HTMLElement>('input, select')!.focus();
  });
  read();
  apply();

  // On a phone the controls stay folded away, unless the address already holds a choice.
  const toggle = find<HTMLButtonElement>('.filters-toggle');
  const unfold = (open: boolean) => {
    form.classList.toggle('open', open);
    toggle?.setAttribute('aria-expanded', String(open));
  };
  toggle?.addEventListener('click', () => unfold(!form.classList.contains('open')));
  unfold(controls.some(isActive) || !isDefaultOrder());
}
