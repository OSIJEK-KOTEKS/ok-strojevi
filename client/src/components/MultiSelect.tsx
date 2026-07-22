import { useEffect, useRef, useState } from 'react';

interface Props {
  /** Selectable options as [value, label] pairs, already sorted for display. */
  options: [string, string][];
  /** Currently selected values. An empty array means "everything". */
  value: string[];
  onChange: (next: string[]) => void;
  /** Shown when nothing is selected — i.e. when the filter is inactive. */
  allLabel: string;
  placeholder?: string;
}

/**
 * A checkbox dropdown for filtering by several values at once.
 *
 * An empty selection deliberately means "all", not "none": a report with no
 * machine picked should cover every machine rather than come back empty.
 */
export function MultiSelect({
  options,
  value,
  onChange,
  allLabel,
  placeholder = 'Pretraži…',
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = options.filter(([, label]) => label.toLowerCase().includes(q));

  function toggle(key: string) {
    onChange(
      value.includes(key) ? value.filter((v) => v !== key) : [...value, key]
    );
  }

  // Every option ticked covers the same set as none ticked, so it reads as "all"
  // rather than "Odabrano: 37".
  const allPicked = options.length > 0 && value.length === options.length;

  const summary =
    value.length === 0 || allPicked
      ? allLabel
      : value.length === 1
        ? options.find(([k]) => k === value[0])?.[1] ?? '1 odabran'
        : `Odabrano: ${value.length}`;

  /** Tick every option currently shown, keeping anything hidden by the search. */
  function selectAllShown() {
    const shown = filtered.map(([k]) => k);
    onChange([...new Set([...value, ...shown])]);
  }

  const allShownPicked =
    filtered.length > 0 && filtered.every(([k]) => value.includes(k));

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="field flex items-center justify-between gap-2 text-left"
      >
        <span className={value.length === 0 ? 'text-slate-500' : 'text-slate-900'}>
          {summary}
        </span>
        <span aria-hidden className="text-slate-400">
          ▾
        </span>
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 rounded-md border border-slate-200 bg-white shadow-lg z-20">
          <div className="p-2 border-b border-slate-100">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="field"
            />
          </div>
          {/* Actions rather than a "select all" checkbox: an empty selection
              already covers everything, so such a checkbox would be ticked and
              unticked to the same effect. */}
          {filtered.length > 0 && (
            <div className="flex gap-2 px-2 py-2 border-b border-slate-100">
              <button
                type="button"
                onClick={selectAllShown}
                disabled={allShownPicked}
                className="btn-secondary btn-sm flex-1 disabled:opacity-50"
              >
                {q === '' ? 'Odaberi sve' : `Odaberi prikazane (${filtered.length})`}
              </button>
              <button
                type="button"
                onClick={() => onChange([])}
                disabled={value.length === 0}
                className="btn-secondary btn-sm flex-1 disabled:opacity-50"
              >
                Poništi odabir
              </button>
            </div>
          )}
          <ul className="max-h-60 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <li className="px-3 py-2 text-sm text-slate-400">Nema rezultata</li>
            ) : (
              filtered.map(([key, label]) => (
                <li key={key}>
                  <label className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-blue-50">
                    <input
                      type="checkbox"
                      checked={value.includes(key)}
                      onChange={() => toggle(key)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-slate-900">{label}</span>
                  </label>
                </li>
              ))
            )}
          </ul>
          {value.length > 0 && (
            <div className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
              Odabrano: {value.length} / {options.length}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
