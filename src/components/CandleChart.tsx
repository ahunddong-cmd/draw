"use client";

import { useEffect, useRef, useState } from "react";
import { formatKrwPrice, movingAverage, type Candle } from "@/lib/coin-board";

type Props = {
  candles: Candle[];
  detailed?: boolean; // 메인 차트: 이동평균선·거래대금·날짜·현재가 라벨까지 표시
  // 화면에 그릴 최근 캔들 수. 이동평균은 받은 캔들 전체로 계산해서 차트 왼쪽 끝부터 선이 이어지게 한다.
  visibleCount?: number;
};

const UP = "#f75467";
const DOWN = "#4d9fff";
const MA_SHORT = { period: 20, color: "#ff8a1f" };
const MA_LONG = { period: 60, color: "#7fd3e6" };

// 외부 차트 라이브러리 없이 SVG로 일봉 캔들을 그린다.
// 컨테이너 실제 픽셀 크기를 재서 좌표를 계산하므로 선 굵기가 늘어나 보이지 않는다.
export default function CandleChart({ candles: allCandles, detailed = false, visibleCount }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { width, height } = size;
  const start = visibleCount ? Math.max(0, allCandles.length - visibleCount) : 0;
  const candles = allCandles.slice(start);
  const ready = width > 0 && height > 0 && candles.length > 0;

  return (
    <div ref={containerRef} className="relative h-full w-full">
      {ready && (
        <ChartSvg
          candles={candles}
          maShort={detailed ? movingAverage(allCandles, MA_SHORT.period).slice(start) : []}
          maLong={detailed ? movingAverage(allCandles, MA_LONG.period).slice(start) : []}
          width={width}
          height={height}
          detailed={detailed}
        />
      )}
    </div>
  );
}

function ChartSvg({
  candles,
  maShort,
  maLong,
  width,
  height,
  detailed,
}: {
  candles: Candle[];
  maShort: (number | null)[];
  maLong: (number | null)[];
  width: number;
  height: number;
  detailed: boolean;
}) {
  // 영역 배치: 오른쪽은 현재가 라벨, 아래는 거래대금 막대와 날짜 자리
  const priceLabelWidth = detailed ? 118 : 0;
  const dateAxisHeight = detailed ? 26 : 0;
  const volumeHeight = detailed ? height * 0.18 : 0;
  const padTop = detailed ? 16 : 6;
  const plotWidth = width - priceLabelWidth;
  const priceBottom = height - dateAxisHeight - volumeHeight - (detailed ? 8 : 4);

  // 가격 범위는 캔들 고가/저가와 이동평균선이 모두 들어오도록 잡는다.
  const values = candles.flatMap((c) => [c.high, c.low]);
  for (const v of [...maShort, ...maLong]) if (v !== null) values.push(v);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || max || 1;

  const y = (price: number) => padTop + ((max - price) / range) * (priceBottom - padTop);
  const step = plotWidth / candles.length;
  const x = (i: number) => i * step + step / 2;
  const bodyWidth = Math.max(1, step * 0.6);

  const maxVolume = Math.max(...candles.map((c) => c.volume)) || 1;
  const volumeTop = height - dateAxisHeight - volumeHeight;

  const linePath = (series: (number | null)[]) =>
    series
      .map((v, i) => (v === null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`))
      .filter(Boolean)
      .map((p, i) => `${i === 0 ? "M" : "L"}${p}`)
      .join(" ");

  const last = candles[candles.length - 1];
  const lastColor = last.close >= last.open ? UP : DOWN;

  // 날짜 눈금은 대략 7일 간격으로 표시한다.
  const dateTicks = detailed
    ? candles
        .map((c, i) => ({ i, label: c.time.slice(5) }))
        .filter(({ i }) => (candles.length - 1 - i) % 7 === 0)
    : [];

  return (
    <svg width={width} height={height} className="absolute inset-0">
      {/* 가로 보조선 */}
      {detailed &&
        [0.25, 0.5, 0.75].map((r) => (
          <line
            key={r}
            x1={0}
            x2={plotWidth}
            y1={padTop + r * (priceBottom - padTop)}
            y2={padTop + r * (priceBottom - padTop)}
            stroke="#ffffff"
            strokeOpacity={0.06}
          />
        ))}

      {/* 캔들 */}
      {candles.map((c, i) => {
        const color = c.close >= c.open ? UP : DOWN;
        const top = y(Math.max(c.open, c.close));
        const bottom = y(Math.min(c.open, c.close));
        return (
          <g key={c.time}>
            <line x1={x(i)} x2={x(i)} y1={y(c.high)} y2={y(c.low)} stroke={color} strokeWidth={1} />
            <rect
              x={x(i) - bodyWidth / 2}
              y={top}
              width={bodyWidth}
              height={Math.max(1, bottom - top)}
              fill={color}
            />
          </g>
        );
      })}

      {/* 이동평균선 */}
      {detailed && (
        <>
          <path d={linePath(maLong)} fill="none" stroke={MA_LONG.color} strokeWidth={2} />
          <path d={linePath(maShort)} fill="none" stroke={MA_SHORT.color} strokeWidth={2} />
        </>
      )}

      {/* 거래대금 막대 */}
      {detailed &&
        candles.map((c, i) => {
          const h = (c.volume / maxVolume) * volumeHeight;
          return (
            <rect
              key={`v-${c.time}`}
              x={x(i) - bodyWidth / 2}
              y={volumeTop + volumeHeight - h}
              width={bodyWidth}
              height={Math.max(1, h)}
              fill={c.close >= c.open ? UP : DOWN}
              opacity={0.75}
            />
          );
        })}

      {/* 날짜 눈금 */}
      {dateTicks.map(({ i, label }) => (
        <text
          key={`d-${i}`}
          x={x(i)}
          y={height - 6}
          textAnchor="middle"
          fontSize={16}
          fill="#8a8f98"
        >
          {label}
        </text>
      ))}

      {/* 현재가 점선 + 라벨 */}
      {detailed && (
        <>
          <line
            x1={0}
            x2={plotWidth}
            y1={y(last.close)}
            y2={y(last.close)}
            stroke={lastColor}
            strokeDasharray="4 4"
            strokeOpacity={0.8}
          />
          <rect
            x={plotWidth + 4}
            y={y(last.close) - 14}
            width={priceLabelWidth - 6}
            height={28}
            rx={4}
            fill={lastColor}
          />
          <text
            x={plotWidth + 4 + (priceLabelWidth - 6) / 2}
            y={y(last.close) + 6}
            textAnchor="middle"
            fontSize={16}
            fontWeight={700}
            fill="#fff"
          >
            {formatKrwPrice(last.close)}
          </text>
        </>
      )}
    </svg>
  );
}
