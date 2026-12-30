import React, { useEffect, useRef } from 'react';

export interface AnimatedCurrencyValueProps {
  value: number;
  formatCurrency: (val: number) => string;
  isReady?: boolean;
  durationMs?: number;
  className?: string;
}

/**
 * Checks whether the user prefers reduced motion via CSS media query.
 */
export const prefersReducedMotion = (): boolean => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

/**
 * Computes a single ease-out cubic frame value for the count-up animation,
 * guaranteeing that elapsed >= duration returns the exact target value.
 */
export const computeCountUpFrameValue = (
  targetValue: number,
  elapsedMs: number,
  durationMs: number = 1200
): number => {
  if (!isFinite(targetValue) || isNaN(targetValue)) return 0;
  if (durationMs <= 0 || elapsedMs >= durationMs) return targetValue;
  if (elapsedMs <= 0) return 0;

  const t = Math.min(1, Math.max(0, elapsedMs / durationMs));
  const eased = 1 - Math.pow(1 - t, 3);
  const interpolated = targetValue * eased;

  // Keep intermediate rupees clean when target is whole-number-like or Preserve 2 decimals
  return Number.isInteger(targetValue)
    ? Math.round(interpolated)
    : Math.round(interpolated * 100) / 100;
};

/**
 * Starts a requestAnimationFrame count-up that mutates only the target text node,
 * avoiding React component tree re-renders during animation frames.
 */
export const startCountUpAnimation = (params: {
  targetValue: number;
  durationMs: number;
  formatCurrency: (val: number) => string;
  onFrameText: (formatted: string) => void;
  reducedMotion?: boolean;
}): (() => void) => {
  const {
    targetValue,
    durationMs,
    formatCurrency,
    onFrameText,
    reducedMotion = prefersReducedMotion(),
  } = params;

  if (
    reducedMotion ||
    targetValue <= 0 ||
    !isFinite(targetValue) ||
    typeof requestAnimationFrame !== 'function'
  ) {
    onFrameText(formatCurrency(targetValue));
    return () => {};
  }

  let rafId = 0;
  let cancelled = false;
  let startTimestamp: number | null = null;

  onFrameText(formatCurrency(0));

  const step = (now: number) => {
    if (cancelled) return;
    if (startTimestamp === null) {
      startTimestamp = now;
    }
    const elapsed = now - startTimestamp;
    const frameValue = computeCountUpFrameValue(targetValue, elapsed, durationMs);
    onFrameText(formatCurrency(frameValue));

    if (elapsed < durationMs) {
      rafId = requestAnimationFrame(step);
    } else {
      onFrameText(formatCurrency(targetValue));
    }
  };

  rafId = requestAnimationFrame(step);

  return () => {
    cancelled = true;
    if (rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
  };
};

/**
 * Displays a formatted currency amount with a single initial ~1.2s count-up from 0
 * when the card first reveals loaded data. Subsequent updates (tab switches, currency
 * toggles) write the exact formatted value directly without restarting from 0.
 */
export const AnimatedCurrencyValue: React.FC<AnimatedCurrencyValueProps> = ({
  value,
  formatCurrency,
  isReady = true,
  durationMs = 1200,
  className = '',
}) => {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const hasAnimatedInitialRef = useRef(false);
  const formatRef = useRef(formatCurrency);
  formatRef.current = formatCurrency;

  const cancelRafRef = useRef<(() => void) | null>(null);
  const safeValue = isFinite(value) && !isNaN(value) ? value : 0;

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    if (!isReady) {
      el.textContent = formatRef.current(safeValue);
      return;
    }

    if (!hasAnimatedInitialRef.current) {
      hasAnimatedInitialRef.current = true;
      cancelRafRef.current?.();
      cancelRafRef.current = startCountUpAnimation({
        targetValue: safeValue,
        durationMs,
        formatCurrency: (val) => formatRef.current(val),
        onFrameText: (formatted) => {
          if (spanRef.current) {
            spanRef.current.textContent = formatted;
          }
        },
      });
      return () => {
        cancelRafRef.current?.();
        cancelRafRef.current = null;
      };
    }

    // After initial entrance, cancel any in-flight initial sweep and show exact target
    cancelRafRef.current?.();
    cancelRafRef.current = null;
    el.textContent = formatCurrency(safeValue);
  }, [isReady, safeValue, durationMs, formatCurrency]);

  return (
    <span ref={spanRef} className={className}>
      {formatCurrency(safeValue)}
    </span>
  );
};
