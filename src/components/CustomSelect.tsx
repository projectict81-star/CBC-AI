import React, {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface SelectOptionItem {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface AppSelectProps {
  value: string | number;
  onChange?: (e: { target: { value: string } }) => void;
  onValueChange?: (value: string) => void;
  children?: React.ReactNode;
  options?: SelectOptionItem[];
  className?: string;
  disabled?: boolean;
  label?: string;
  placeholder?: string;
  'aria-label'?: string;
  name?: string;
  id?: string;
  required?: boolean;
  searchable?: boolean;
}

function extractText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return '';
}

function parseOptionsFromChildren(children: React.ReactNode): SelectOptionItem[] {
  const result: SelectOptionItem[] = [];
  const visit = (nodes: React.ReactNode) => {
    React.Children.forEach(nodes, (child) => {
      if (!child) return;
      if (Array.isArray(child)) {
        visit(child);
        return;
      }
      if (!React.isValidElement<Record<string, unknown>>(child)) return;
      if (child.type === React.Fragment) {
        visit(child.props.children as React.ReactNode);
        return;
      }
      if (child.type === 'option') {
        const text = extractText(child.props.children as React.ReactNode).trim();
        const rawVal = child.props.value;
        const val = rawVal !== undefined && rawVal !== null ? String(rawVal) : text;
        result.push({
          value: val,
          label: text || val,
          disabled: Boolean(child.props.disabled),
        });
      }
    });
  };
  visit(children);
  return result;
}

function detectIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 640;
}

/**
 * Custom styled select matching the Uganda CBC AI visual system.
 * Renders a touch-friendly bottom sheet on mobile (replacing the native OS
 * radio popup) and an anchored dropdown popover on desktop.
 */
export function AppSelect({
  value,
  onChange,
  onValueChange,
  children,
  options: optionsProp,
  className = '',
  disabled = false,
  label,
  placeholder = 'Select an option',
  'aria-label': ariaLabel,
  id,
  name,
  searchable,
}: AppSelectProps) {
  const autoId = useId();
  const listboxId = `${autoId}-listbox`;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const activeOptionRef = useRef<HTMLButtonElement | null>(null);

  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(detectIsMobile);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
    openUp: boolean;
  } | null>(null);

  const options = useMemo(
    () => (optionsProp ? optionsProp : parseOptionsFromChildren(children)),
    [optionsProp, children]
  );

  const stringValue = value === undefined || value === null ? '' : String(value);
  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === stringValue),
    [options, stringValue]
  );

  const showSearch = searchable ?? options.length >= 8;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [options, query]);

  const sheetTitle = label || ariaLabel || 'Choose an option';

  const commitValue = (nextVal: string) => {
    onValueChange?.(nextVal);
    onChange?.({ target: { value: nextVal } });
    setOpen(false);
    setQuery('');
    window.setTimeout(() => {
      triggerRef.current?.focus({ preventScroll: true });
    }, 0);
  };

  const closeMenu = () => {
    setOpen(false);
    setQuery('');
  };

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const mobile = window.innerWidth < 640;
    setIsMobile(mobile);
    if (mobile) {
      setCoords(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    const gap = 6;
    const viewportMargin = 12;
    const spaceBelow = window.innerHeight - rect.bottom - viewportMargin;
    const spaceAbove = rect.top - viewportMargin;
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(160, Math.min(300, (openUp ? spaceAbove : spaceBelow) - gap));
    const width = Math.min(Math.max(rect.width, 200), window.innerWidth - viewportMargin * 2);
    const maxLeft = window.innerWidth - width - viewportMargin;
    const left = Math.max(viewportMargin, Math.min(rect.left, maxLeft));

    setCoords({
      top: openUp ? rect.top - gap : rect.bottom + gap,
      left,
      width,
      maxHeight,
      openUp,
    });
  };

  const filteredOptionsRef = useRef(filteredOptions);
  const highlightedIndexRef = useRef(highlightedIndex);
  filteredOptionsRef.current = filteredOptions;
  highlightedIndexRef.current = highlightedIndex;

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const initialList = filteredOptionsRef.current;
    const selectedIdx = initialList.findIndex((o) => o.value === stringValue);
    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);

    const handleKey = (e: KeyboardEvent) => {
      const list = filteredOptionsRef.current;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu();
        triggerRef.current?.focus({ preventScroll: true });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => {
          if (list.length === 0) return -1;
          let next = (prev + 1) % list.length;
          let guard = 0;
          while (list[next]?.disabled && guard < list.length) {
            next = (next + 1) % list.length;
            guard++;
          }
          return next;
        });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) => {
          if (list.length === 0) return -1;
          let next = (prev - 1 + list.length) % list.length;
          let guard = 0;
          while (list[next]?.disabled && guard < list.length) {
            next = (next - 1 + list.length) % list.length;
            guard++;
          }
          return next;
        });
      } else if (e.key === 'Enter' && document.activeElement !== searchInputRef.current) {
        const idx = highlightedIndexRef.current;
        if (idx >= 0 && list[idx] && !list[idx].disabled) {
          e.preventDefault();
          commitValue(list[idx].value);
        }
      }
    };

    const handleResize = () => updatePosition();
    const handleScroll = (e: Event) => {
      if (panelRef.current && e.target instanceof Node && panelRef.current.contains(e.target)) {
        return;
      }
      if (!detectIsMobile()) {
        updatePosition();
      }
    };

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (panelRef.current?.contains(target) || triggerRef.current?.contains(target))
      ) {
        return;
      }
      closeMenu();
    };

    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });

    const lockedBody = detectIsMobile();
    const prevOverflow = lockedBody ? document.body.style.overflow : '';
    if (lockedBody) {
      document.body.style.overflow = 'hidden';
    }

    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      if (lockedBody) {
        document.body.style.overflow = prevOverflow;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (showSearch && !isMobile) {
      window.setTimeout(() => searchInputRef.current?.focus({ preventScroll: true }), 20);
    } else if (activeOptionRef.current) {
      activeOptionRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [open, isMobile, showSearch]);

  useEffect(() => {
    if (!open) return;
    setHighlightedIndex(filteredOptions.length > 0 ? 0 : -1);
  }, [query, filteredOptions.length, open]);

  const handleToggle = () => {
    if (disabled) return;
    if (open) {
      closeMenu();
    } else {
      setIsMobile(detectIsMobile());
      setQuery('');
      setOpen(true);
    }
  };

  const renderOptionsList = (mobileLayout: boolean) => (
    <div
      id={listboxId}
      role="listbox"
      aria-label={sheetTitle}
      className={
        mobileLayout
          ? 'overflow-y-auto overscroll-contain px-2 pb-4 max-h-[60vh]'
          : 'overflow-y-auto overscroll-contain p-1.5'
      }
      style={!mobileLayout && coords ? { maxHeight: `${coords.maxHeight}px` } : undefined}
    >
      {filteredOptions.length === 0 ? (
        <div className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
          No matching options found.
        </div>
      ) : (
        filteredOptions.map((opt, idx) => {
          const isSelected = opt.value === stringValue;
          const isHighlighted = !mobileLayout && idx === highlightedIndex;
          return (
            <button
              key={`${opt.value}-${idx}`}
              ref={isSelected ? activeOptionRef : undefined}
              type="button"
              role="option"
              aria-selected={isSelected}
              disabled={opt.disabled}
              onMouseEnter={() => {
                if (!mobileLayout && !opt.disabled) setHighlightedIndex(idx);
              }}
              onClick={() => {
                if (!opt.disabled) commitValue(opt.value);
              }}
              className={`w-full text-left flex items-center justify-between gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0d6a45]/40 ${
                mobileLayout
                  ? 'min-h-[48px] px-3.5 py-3 text-[15px] rounded-xl my-0.5'
                  : 'min-h-[36px] px-3 py-2 text-xs sm:text-[13px] rounded-lg'
              } ${
                opt.disabled
                  ? 'opacity-45 cursor-not-allowed text-slate-400 dark:text-slate-500'
                  : isSelected
                    ? 'bg-[#f2fbf6] dark:bg-emerald-950/60 text-[#0d6a45] dark:text-emerald-300 font-semibold'
                    : isHighlighted
                      ? 'bg-slate-100 dark:bg-slate-800 text-[#0b1d36] dark:text-white'
                      : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/80'
              }`}
            >
              <span className="truncate">{opt.label}</span>
              {isSelected && (
                <Check className="h-4 w-4 shrink-0 text-[#0d6a45] dark:text-emerald-400" strokeWidth={2.5} />
              )}
            </button>
          );
        })
      )}
    </div>
  );

  const renderSearchBox = (mobileLayout: boolean) =>
    showSearch ? (
      <div className={mobileLayout ? 'px-4 pb-3' : 'p-2 border-b border-slate-100 dark:border-slate-800'}>
        <div className="relative">
          <Search
            className="h-4 w-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filteredOptions.length === 1 && !filteredOptions[0].disabled) {
                e.preventDefault();
                commitValue(filteredOptions[0].value);
              }
            }}
            placeholder="Search options..."
            aria-label={`Search ${sheetTitle}`}
            className={`w-full pl-9 pr-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0d6a45]/35 focus:border-[#0d6a45] ${
              mobileLayout ? 'h-11 text-sm' : 'h-8 text-xs'
            }`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    ) : null;

  const popup =
    open && typeof document !== 'undefined'
      ? createPortal(
          isMobile ? (
            <div className="fixed inset-0 z-[100] flex flex-col justify-end">
              <button
                type="button"
                aria-label="Close selection menu"
                onClick={closeMenu}
                className="fixed inset-0 bg-[#061121]/45 dark:bg-black/65 backdrop-blur-[2px] cursor-default"
              />
              <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-label={sheetTitle}
                className="relative z-10 w-full bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 rounded-t-2xl shadow-2xl shadow-[#061121]/25 dark:shadow-black/70 overflow-hidden pb-[env(safe-area-inset-bottom)] animate-[selectSheetUp_180ms_cubic-bezier(0.16,1,0.3,1)]"
              >
                <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 mb-1" />
                <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-[#0b1d36] dark:text-white truncate">
                      {sheetTitle}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {filteredOptions.length} {filteredOptions.length === 1 ? 'option' : 'options'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeMenu}
                    aria-label="Close"
                    className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="pt-2.5">
                  {renderSearchBox(true)}
                  {renderOptionsList(true)}
                </div>
              </div>
            </div>
          ) : (
            <div
              ref={panelRef}
              className="fixed z-[100] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl shadow-[#0b1d36]/12 dark:shadow-black/50 overflow-hidden animate-[selectFadeIn_140ms_cubic-bezier(0.16,1,0.3,1)]"
              style={
                coords
                  ? {
                      left: `${coords.left}px`,
                      width: `${coords.width}px`,
                      top: coords.openUp ? undefined : `${coords.top}px`,
                      bottom: coords.openUp ? `${window.innerHeight - coords.top}px` : undefined,
                    }
                  : { visibility: 'hidden' }
              }
            >
              {renderSearchBox(false)}
              {renderOptionsList(false)}
            </div>
          ),
          document.body
        )
      : null;

  const hasCustomSurface =
    /\bbg-/.test(className) || /\bborder/.test(className) || /\brounded/.test(className);

  const defaultSurface = hasCustomSurface
    ? ''
    : 'rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100';

  return (
    <>
      {name && <input type="hidden" name={name} value={stringValue} />}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel || label}
        onClick={handleToggle}
        className={`${defaultSurface} ${className} inline-flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed hover:border-[#0d6a45]/60 dark:hover:border-emerald-500/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0d6a45]/35 focus-visible:border-[#0d6a45] ${
          open ? 'ring-2 ring-[#0d6a45]/30 border-[#0d6a45] dark:border-emerald-500' : ''
        }`}
      >
        <span className="truncate flex-1 min-w-0">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#0d6a45] dark:text-emerald-400' : ''
          }`}
        />
      </button>
      {popup}
    </>
  );
}
