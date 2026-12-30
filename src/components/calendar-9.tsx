'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { Calendar } from './ui/calendar'
import { Calendar as CalendarIcon, ChevronDown } from 'lucide-react'

const buildValidatedLocalDate = (year: number, monthIndex: number, day: number): Date | undefined => {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(monthIndex) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    year > 2100 ||
    monthIndex < 0 ||
    monthIndex > 11 ||
    day < 1 ||
    day > 31
  ) {
    return undefined;
  }
  const dt = new Date(year, monthIndex, day);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== monthIndex ||
    dt.getDate() !== day
  ) {
    return undefined;
  }
  return dt;
};

/**
 * Parses a date string or Date into a local calendar Date without UTC day-shift.
 * Supports `YYYY-MM-DD`, ISO timestamps (`YYYY-MM-DDTHH:mm...`), and `DD-MM-YYYY` / `DD/MM/YYYY`.
 */
export const parseYMDDate = (dateStr?: string | Date): Date | undefined => {
  if (!dateStr) return undefined;
  if (dateStr instanceof Date) {
    if (isNaN(dateStr.getTime())) return undefined;
    return new Date(dateStr.getFullYear(), dateStr.getMonth(), dateStr.getDate());
  }
  if (typeof dateStr === 'string') {
    const trimmed = dateStr.trim();
    if (!trimmed) return undefined;

    const ymdMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:$|T|\s)/);
    if (ymdMatch) {
      const y = parseInt(ymdMatch[1], 10);
      const m = parseInt(ymdMatch[2], 10) - 1;
      const d = parseInt(ymdMatch[3], 10);
      return buildValidatedLocalDate(y, m, d);
    }

    const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmyMatch) {
      const d = parseInt(dmyMatch[1], 10);
      const m = parseInt(dmyMatch[2], 10) - 1;
      const y = parseInt(dmyMatch[3], 10);
      return buildValidatedLocalDate(y, m, d);
    }

    const fallback = new Date(trimmed);
    if (isNaN(fallback.getTime())) return undefined;
    return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate());
  }
  return undefined;
};

export const formatYMDDate = (date?: Date): string => {
  if (!date || isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const normalizeYMDString = (dateStr?: string | Date): string => {
  const parsed = parseYMDDate(dateStr);
  return parsed ? formatYMDDate(parsed) : '';
};

export const formatDisplayDate = (dateStr?: string | Date): string => {
  const d = parseYMDDate(dateStr);
  if (!d) return 'Select Date';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = String(d.getDate()).padStart(2, '0');
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
};

export interface Calendar9Props {
  selectedDate?: Date;
  onSelectDate?: (date: Date | undefined) => void;
  className?: string;
}

export const Calendar9: React.FC<Calendar9Props> = ({
  selectedDate,
  onSelectDate,
  className = ''
}) => {
  const [internalDate, setInternalDate] = useState<Date | undefined>(selectedDate || new Date());
  const activeDate = selectedDate !== undefined ? selectedDate : internalDate;

  const [displayMonth, setDisplayMonth] = useState<Date>(
    () => activeDate || new Date()
  );

  const activeTime = activeDate ? activeDate.getTime() : null;
  useEffect(() => {
    if (activeDate) {
      setDisplayMonth(new Date(activeDate.getFullYear(), activeDate.getMonth(), 1));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTime]);

  const handleSelect = (d: Date | undefined) => {
    if (selectedDate === undefined) setInternalDate(d);
    if (d) {
      setDisplayMonth(new Date(d.getFullYear(), d.getMonth(), 1));
    }
    onSelectDate?.(d);
  };

  return (
    <div className={`p-2 rounded-2xl bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-800 shadow-xl ${className}`}>
      <Calendar
        mode='single'
        month={displayMonth}
        onMonthChange={setDisplayMonth}
        selected={activeDate}
        onSelect={handleSelect}
        captionLayout='dropdown'
        startMonth={new Date(1970, 0)}
        endMonth={new Date(2060, 11)}
        className='[&_option]:bg-white dark:[&_option]:bg-[#0d0f17] [&_option]:text-slate-900 dark:[&_option]:text-white'
      />
      <p className='mt-2 text-center text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider' role='region'>
        Month and year selector
      </p>
    </div>
  );
};

export interface DatePickerFieldProps {
  label?: string;
  value: string; // YYYY-MM-DD
  onChange: (dateStr: string) => void;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  className?: string;
  required?: boolean;
}

export const DatePickerField: React.FC<DatePickerFieldProps> = ({
  label,
  value,
  onChange,
  placeholder = 'Select Date',
  error,
  disabled = false,
  className = '',
  required = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState<React.CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const parsedDate = parseYMDDate(value);
  const displayText = parsedDate ? formatDisplayDate(parsedDate) : placeholder;

  const updatePopoverPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === 'undefined') return;

    if (window.innerWidth < 640) {
      setPopoverStyle({
        position: 'fixed',
        left: '50%',
        top: '50%',
        transform: 'translate(-50%, -50%)',
        zIndex: 99999,
        maxWidth: 'calc(100vw - 16px)',
      });
      return;
    }

    const rect = trigger.getBoundingClientRect();
    const estimatedHeight = 350;
    const estimatedWidth = Math.min(316, window.innerWidth - 16);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

    const maxLeft = Math.max(8, window.innerWidth - estimatedWidth - 8);
    const left = Math.min(Math.max(8, rect.left), maxLeft);

    if (openUpward) {
      setPopoverStyle({
        position: 'fixed',
        left,
        bottom: Math.max(8, window.innerHeight - rect.top + 6),
        zIndex: 99999,
        maxWidth: 'calc(100vw - 16px)',
      });
    } else {
      setPopoverStyle({
        position: 'fixed',
        left,
        top: Math.min(rect.bottom + 6, Math.max(8, window.innerHeight - estimatedHeight - 8)),
        zIndex: 99999,
        maxWidth: 'calc(100vw - 16px)',
      });
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePopoverPosition();

    const handlePointerDownOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      const inTrigger = containerRef.current?.contains(target);
      const inPopover = popoverRef.current?.contains(target);
      if (!inTrigger && !inPopover) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleReposition = () => updatePopoverPosition();

    document.addEventListener('pointerdown', handlePointerDownOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, updatePopoverPosition]);

  const handleDateSelect = (d: Date | undefined) => {
    if (d) {
      const ymd = formatYMDDate(d);
      onChange(ymd);
    }
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 mb-1.5 uppercase tracking-wider">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between rounded-xl border ${
          error
            ? 'border-red-500 ring-red-500/10'
            : isOpen
            ? 'border-indigo-500 ring-4 ring-indigo-500/10'
            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
        } bg-white dark:bg-[#0d0f17] py-2.5 px-3.5 text-xs font-bold text-slate-900 dark:text-white transition-all cursor-pointer disabled:opacity-50 min-h-[44px]`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <CalendarIcon className="h-4 w-4 text-indigo-500 dark:text-indigo-400 shrink-0" />
          <span className={`truncate ${parsedDate ? 'text-slate-900 dark:text-white' : 'text-slate-400'}`}>
            {displayText}
          </span>
        </div>
        <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform shrink-0 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {error && <p className="text-red-500 text-xs mt-1 font-semibold">{error}</p>}

      {isOpen && typeof document !== 'undefined' && createPortal(
        <>
          <div
            className="sm:hidden fixed inset-0 z-[99998] bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setIsOpen(false)}
          />
          <div
            ref={popoverRef}
            style={popoverStyle}
            className="animate-in fade-in zoom-in-95 duration-150 shadow-2xl"
          >
            <Calendar9
              selectedDate={parsedDate}
              onSelectDate={handleDateSelect}
            />
          </div>
        </>,
        document.body
      )}
    </div>
  );
};

export default Calendar9;
