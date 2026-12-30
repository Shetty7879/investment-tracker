import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AnimatedCurrencyValue,
  computeCountUpFrameValue,
  startCountUpAnimation,
} from './AnimatedCurrencyValue';

const formatInr = (val: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: val % 1 === 0 ? 0 : 2,
  }).format(val);

describe('AnimatedCurrencyValue', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('computes ease-out frame values cleanly and lands on exact target value', () => {
    expect(computeCountUpFrameValue(233230, 0, 1200)).toBe(0);
    const midpoint = computeCountUpFrameValue(233230, 600, 1200);
    // Ease-out cubic reaches 87.5% at half duration
    expect(midpoint).toBeGreaterThan(150000);
    expect(midpoint).toBeLessThan(233230);
    expect(computeCountUpFrameValue(233230, 1200, 1200)).toBe(233230);
    expect(computeCountUpFrameValue(233230, 1500, 1200)).toBe(233230);
    expect(computeCountUpFrameValue(1250.75, 1200, 1200)).toBe(1250.75);
  });

  it('runs a ~1.2s requestAnimationFrame count-up from 0 to actual value and finishes with exact value', () => {
    const callbacks: Array<(ts: number) => void> = [];
    vi.stubGlobal('requestAnimationFrame', (cb: (ts: number) => void) => {
      callbacks.push(cb);
      return callbacks.length;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    const frames: string[] = [];
    const cleanup = startCountUpAnimation({
      targetValue: 233230,
      durationMs: 1200,
      formatCurrency: formatInr,
      onFrameText: (txt) => frames.push(txt),
      reducedMotion: false,
    });

    expect(frames[0]).toBe('₹0');
    expect(callbacks.length).toBe(1);

    // Frame at t = 100ms (start timestamp initialized)
    callbacks[0](100);
    // Frame at t = 700ms (600ms elapsed)
    callbacks[1](700);
    // Frame at t = 1350ms (1250ms elapsed -> completed)
    callbacks[2](1350);

    expect(frames[frames.length - 1]).toBe(formatInr(233230));
    expect(callbacks.length).toBe(3); // Stops scheduling once finished
    cleanup();
  });

  it('respects prefers-reduced-motion by rendering final amount immediately without scheduling frames', () => {
    const rafSpy = vi.fn();
    vi.stubGlobal('requestAnimationFrame', rafSpy);

    const frames: string[] = [];
    startCountUpAnimation({
      targetValue: 125000,
      durationMs: 1200,
      formatCurrency: formatInr,
      onFrameText: (txt) => frames.push(txt),
      reducedMotion: true,
    });

    expect(rafSpy).not.toHaveBeenCalled();
    expect(frames).toEqual([formatInr(125000)]);
  });

  it('renders formatted fallback amount on initial markup without layout shift classes missing', () => {
    const html = renderToStaticMarkup(
      <AnimatedCurrencyValue
        value={245680}
        formatCurrency={formatInr}
        className="tabular-nums"
      />
    );

    expect(html).toContain('₹2,45,680');
    expect(html).toContain('tabular-nums');
  });
});
