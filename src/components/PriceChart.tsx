"use client";
/** Candles and volume with TradingView lightweight-charts. Negative prices plot on a normal (not log or %) scale. */
import { CandlestickSeries, ColorType, HistogramSeries, LineStyle, createChart, type IChartApi, type IPriceLine, type ISeriesApi, type UTCTimestamp } from "lightweight-charts";
import { useEffect, useRef } from "react";
import type { Candle, Instrument } from "@/lib/contract";
import { decimalsOf, formatPercentLevel, formatPrice } from "@/lib/format";

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888";
}

export function PriceChart({ candles, inst }: { candles: Candle[] | null; inst: Instrument | undefined }) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const candle = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volume = useRef<ISeriesApi<"Histogram"> | null>(null);
  const zero = useRef<IPriceLine | null>(null);
  const instKey = inst?.id;

  // Create once per instrument (precision and formatter depend on it).
  useEffect(() => {
    const el = box.current;
    if (!el || !inst) return;
    const d = decimalsOf(inst.tickSize);
    const fmt = (p: number) => (inst.quoteKind === "yield" ? formatPercentLevel(p) : formatPrice(p, { decimals: d }));
    const c = createChart(el, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: cssVar("--sp-text-muted"), fontFamily: cssVar("--sp-font-sans"), attributionLogo: true },
      grid: { vertLines: { color: cssVar("--sp-line") }, horzLines: { color: cssVar("--sp-line") } },
      rightPriceScale: { borderColor: cssVar("--sp-line"), mode: 0 },
      timeScale: { borderColor: cssVar("--sp-line"), timeVisible: true, secondsVisible: false },
      localization: { priceFormatter: fmt },
      crosshair: { mode: 1 },
    });
    const cs = c.addSeries(CandlestickSeries, { borderVisible: false, priceFormat: { type: "custom", formatter: fmt, minMove: inst.tickSize } });
    const vs = c.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    c.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    cs.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.22 } });
    chart.current = c;
    candle.current = cs;
    volume.current = vs;
    zero.current = null;

    const paint = () => {
      const up = cssVar("--gp-up");
      const down = cssVar("--gp-down");
      cs.applyOptions({ upColor: up, downColor: down, wickUpColor: up, wickDownColor: down });
      c.applyOptions({
        layout: { textColor: cssVar("--sp-text-muted") },
        grid: { vertLines: { color: cssVar("--sp-line") }, horzLines: { color: cssVar("--sp-line") } },
      });
      vs.applyOptions({ color: cssVar("--sp-text-subtle") });
    };
    paint();
    // Theme and up/down convention live on <html>; repaint when they change.
    const mo = new MutationObserver(paint);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sp-theme", "data-gp-conv"] });
    const mq = matchMedia("(prefers-color-scheme: light)");
    mq.addEventListener("change", paint);
    return () => {
      mo.disconnect();
      mq.removeEventListener("change", paint);
      c.remove();
      chart.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instKey]);

  useEffect(() => {
    const cs = candle.current;
    const vs = volume.current;
    if (!cs || !vs || !candles) return;
    cs.setData(candles.map((k) => ({ time: k.time as UTCTimestamp, open: k.open, high: k.high, low: k.low, close: k.close })));
    vs.setData(candles.map((k) => ({ time: k.time as UTCTimestamp, value: k.volume })));
    // Mark zero whenever the visible history touches or crosses it.
    const touchesZero = candles.some((k) => k.low <= 0);
    if (touchesZero && !zero.current) {
      zero.current = cs.createPriceLine({ price: 0, color: cssVar("--sp-text-subtle"), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: "0" });
    } else if (!touchesZero && zero.current) {
      cs.removePriceLine(zero.current);
      zero.current = null;
    }
  }, [candles]);

  return <div ref={box} className="gp-chart" role="img" aria-label={inst ? `${inst.id} candlestick chart` : "Chart"} />;
}
