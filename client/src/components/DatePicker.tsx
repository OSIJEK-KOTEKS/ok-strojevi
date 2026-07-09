import { useEffect, useMemo, useRef, useState } from 'react';

const MONTHS_HR = [
  'Siječanj',
  'Veljača',
  'Ožujak',
  'Travanj',
  'Svibanj',
  'Lipanj',
  'Srpanj',
  'Kolovoz',
  'Rujan',
  'Listopad',
  'Studeni',
  'Prosinac',
];
// Monday-first week, matching Croatian convention.
const WEEKDAYS_HR = ['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Build an ISO 'yyyy-mm-dd' string from local calendar parts (no timezone shift). */
function toIso(y: number, m: number, d: number): string {
  return `${y}-${pad2(m + 1)}-${pad2(d)}`;
}

/** 'yyyy-mm-dd' → 'dd/mm/yyyy'; '' stays ''. */
export function formatDateHr(iso: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

interface Props {
  /** ISO 'yyyy-mm-dd', or '' when empty. */
  value: string;
  onChange: (iso: string) => void;
  id?: string;
  placeholder?: string;
  /** Show a clear affordance (× and "Poništi"). Useful for optional filters. */
  allowClear?: boolean;
}

/**
 * Croatian date picker. Displays the value as dd/mm/yyyy with a calendar
 * popover using Croatian month/day names, and emits an ISO 'yyyy-mm-dd' string.
 * Unlike `<input type="date">`, its format does not depend on the browser locale.
 */
export function DatePicker({
  value,
  onChange,
  id,
  placeholder = 'dd/mm/gggg',
  allowClear,
}: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const today = new Date();
  const todayIso = toIso(today.getFullYear(), today.getMonth(), today.getDate());

  const parsed = useMemo(() => {
    if (value) {
      const [y, m, d] = value.split('-').map(Number);
      if (y && m && d) return { y, m: m - 1, d };
    }
    return null;
  }, [value]);

  const [viewY, setViewY] = useState(parsed?.y ?? today.getFullYear());
  const [viewM, setViewM] = useState(parsed?.m ?? today.getMonth());

  // When opened, jump the calendar to the currently-selected month.
  useEffect(() => {
    if (open && parsed) {
      setViewY(parsed.y);
      setViewM(parsed.m);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const cells = useMemo(() => {
    const startDow = (new Date(viewY, viewM, 1).getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(viewY, viewM + 1, 0).getDate();
    const arr: (number | null)[] = [];
    for (let i = 0; i < startDow; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) arr.push(d);
    return arr;
  }, [viewY, viewM]);

  function shiftMonth(delta: number) {
    let m = viewM + delta;
    let y = viewY;
    if (m < 0) {
      m = 11;
      y--;
    } else if (m > 11) {
      m = 0;
      y++;
    }
    setViewM(m);
    setViewY(y);
  }

  function pick(d: number) {
    onChange(toIso(viewY, viewM, d));
    setOpen(false);
  }

  return (
    <div ref={ref} className="relative">
      <input
        id={id}
        type="text"
        readOnly
        value={formatDateHr(value)}
        placeholder={placeholder}
        onClick={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        className={`field cursor-pointer ${allowClear && value ? 'pr-8' : ''}`}
      />
      {allowClear && value && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            setOpen(false);
          }}
          aria-label="Poništi datum"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
        >
          ×
        </button>
      )}

      {open && (
        <div className="absolute left-0 top-full mt-1 z-20 w-72 rounded-md border border-slate-200 bg-white p-3 shadow-lg">
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="btn-secondary btn-sm"
              aria-label="Prethodni mjesec"
            >
              ‹
            </button>
            <div className="text-sm font-medium text-slate-800">
              {MONTHS_HR[viewM]} {viewY}
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="btn-secondary btn-sm"
              aria-label="Sljedeći mjesec"
            >
              ›
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAYS_HR.map((w) => (
              <div key={w} className="text-center text-xs font-medium text-slate-400">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              if (d === null) return <div key={i} />;
              const iso = toIso(viewY, viewM, d);
              const selected = iso === value;
              const isToday = iso === todayIso;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => pick(d)}
                  className={`h-8 rounded text-sm hover:bg-blue-50 ${
                    selected
                      ? 'bg-blue-600 text-white hover:bg-blue-600'
                      : isToday
                        ? 'ring-1 ring-blue-400 text-slate-800'
                        : 'text-slate-700'
                  }`}
                >
                  {d}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex justify-between">
            <button
              type="button"
              onClick={() => {
                onChange(todayIso);
                setOpen(false);
              }}
              className="btn-link text-sm"
            >
              Danas
            </button>
            {allowClear && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="btn-link text-sm"
              >
                Poništi
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
