"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import CandleChart from "@/components/CandleChart";
import {
  BOARD_COINS,
  CHART_COINS,
  LIST_COINS,
  MAIN_COIN,
  changeArrow,
  changeColor,
  fetchDailyCandles,
  fetchKoreanNames,
  fetchTickers,
  formatChangeRate,
  formatKrwPrice,
  formatRelativeTime,
  formatSignedPrice,
  type BoardEvent,
  type Candle,
  type CoinTicker,
  type NewsItem,
} from "@/lib/coin-board";

// 1920×1080 화면 기준으로 설계하고, 실제 화면 크기에 맞춰 통째로 확대/축소한다.
const DESIGN_WIDTH = 1920;
const DESIGN_HEIGHT = 1080;

const TICKER_INTERVAL_MS = 1000; // 현재가 갱신 주기
const CANDLE_INTERVAL_MS = 60 * 1000; // 일봉 차트 갱신 주기
const NEWS_INTERVAL_MS = 2 * 60 * 1000; // 뉴스 속보 갱신 주기
const EVENTS_INTERVAL_MS = 5 * 60 * 1000; // 이벤트 목록 갱신 주기
const EVENT_ROTATE_MS = 8000; // 이벤트 배너 전환 주기
const FLASH_MS = 700; // 가격 변동 시 깜빡임 유지 시간

const MAIN_CANDLE_COUNT = 90; // 메인 차트에 보이는 일수
const MAIN_CANDLE_FETCH = 150; // 60일 이동평균을 첫 캔들부터 그리려고 더 받아 둔다
const CARD_CANDLE_COUNT = 60;

// 코인 아이콘 대신 쓰는 원형 배지 색 (없는 코인은 빗썸 오렌지)
const COIN_COLORS: Record<string, string> = {
  BTC: "#f7931a",
  ETH: "#627eea",
  BNB: "#f3ba2f",
  XRP: "#23292f",
  TRX: "#eb0029",
  SOL: "#9945ff",
  DOGE: "#c2a633",
  USDT: "#26a17b",
  WLD: "#3a3a3a",
  ADA: "#0033ad",
  PENGU: "#7fb5ff",
  SHIB: "#e42d04",
  PEPE: "#3d9b37",
  XLM: "#14b6e7",
};

type Flash = { dir: "up" | "down"; at: number };

// 창 크기가 바뀔 때마다 배율을 다시 계산한다.
function subscribeResize(callback: () => void) {
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
}
function getScale() {
  return Math.min(window.innerWidth / DESIGN_WIDTH, window.innerHeight / DESIGN_HEIGHT);
}

// 1초 단위 시계. 같은 초 안에서는 같은 값을 돌려줘야 불필요한 재렌더가 없다.
function subscribeClock(callback: () => void) {
  const timer = setInterval(callback, 1000);
  return () => clearInterval(timer);
}
function getClock() {
  return Math.floor(Date.now() / 1000) * 1000;
}

export default function CoinPriceBoard() {
  const scale = useSyncExternalStore(subscribeResize, getScale, () => 1);

  const [names, setNames] = useState<Map<string, string> | null>(null);
  const [tickers, setTickers] = useState<Record<string, CoinTicker>>({});
  const [flashes, setFlashes] = useState<Record<string, Flash>>({});
  const [candles, setCandles] = useState<Record<string, Candle[]>>({});
  const [news, setNews] = useState<NewsItem[]>([]);
  const [events, setEvents] = useState<BoardEvent[]>([]);
  // 서버 렌더링 시점엔 시각을 0으로 두고(시계 숨김), 브라우저에서 1초마다 갱신한다.
  // 서버와 브라우저의 시각 차이로 생기는 hydration 불일치를 막기 위함이다.
  const now = useSyncExternalStore(subscribeClock, getClock, () => 0);
  const [isOffline, setIsOffline] = useState(false);
  // 깜빡임 방향을 정하려고 직전 현재가를 기억해 둔다 (화면에 그릴 값이 아니라 ref로 보관).
  const lastPricesRef = useRef<Record<string, number>>({});

  // 한글 코인 이름은 처음 한 번만 받는다. 실패하면 30초 뒤 다시 시도한다.
  useEffect(() => {
    if (names) return;
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;
    const load = () => {
      fetchKoreanNames(controller.signal)
        .then(setNames)
        .catch(() => {
          if (!controller.signal.aborted) retry = setTimeout(load, 30_000);
        });
    };
    load();
    return () => {
      controller.abort();
      clearTimeout(retry);
    };
  }, [names]);

  // 현재가: 1초마다 갱신하고, 직전 가격과 비교해 오르면 빨강·내리면 파랑으로 깜빡인다.
  useEffect(() => {
    if (!names) return;
    let cancelled = false;
    const load = async () => {
      try {
        const list = await fetchTickers(BOARD_COINS, names);
        if (cancelled) return;
        setIsOffline(false);
        const changed: Record<string, Flash> = {};
        for (const t of list) {
          const before = lastPricesRef.current[t.market];
          if (before !== undefined && before !== t.price) {
            changed[t.market] = { dir: t.price > before ? "up" : "down", at: Date.now() };
          }
          lastPricesRef.current[t.market] = t.price;
        }
        if (Object.keys(changed).length > 0) setFlashes((f) => ({ ...f, ...changed }));
        setTickers(Object.fromEntries(list.map((t) => [t.market, t])));
      } catch {
        if (!cancelled) setIsOffline(true);
      }
    };
    load();
    const timer = setInterval(load, TICKER_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [names]);

  // 일봉 차트: 메인 + 카드 코인들을 1분마다 다시 받는다.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const targets = [
        { market: MAIN_COIN, count: MAIN_CANDLE_FETCH },
        ...CHART_COINS.map((market) => ({ market, count: CARD_CANDLE_COUNT })),
      ];
      const results = await Promise.allSettled(
        targets.map(({ market, count }) => fetchDailyCandles(market, count)),
      );
      if (cancelled) return;
      setCandles((prev) => {
        const next = { ...prev };
        results.forEach((r, i) => {
          if (r.status === "fulfilled") next[targets[i].market] = r.value;
        });
        return next;
      });
    };
    load();
    const timer = setInterval(load, CANDLE_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  // 뉴스 속보
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch("/api/coin-board/news", { cache: "no-store" });
        const data = (await res.json()) as { items?: NewsItem[] };
        if (!cancelled && data.items?.length) setNews(data.items);
      } catch {
        // 실패하면 이전 뉴스를 그대로 유지한다.
      }
    };
    load();
    const timer = setInterval(load, NEWS_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  // 빗썸 이벤트 (운영자가 /coin-board/settings 에서 등록)
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch("/api/coin-board/events", { cache: "no-store" });
        const data = (await res.json()) as { events?: BoardEvent[] };
        if (!cancelled && Array.isArray(data.events)) setEvents(data.events);
      } catch {
        // 실패하면 이전 이벤트를 그대로 유지한다.
      }
    };
    load();
    const timer = setInterval(load, EVENTS_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  // 차트의 마지막(오늘) 캔들은 1초 시세로 실시간 반영한다.
  function liveCandles(market: string): Candle[] {
    const list = candles[market];
    const ticker = tickers[market];
    if (!list?.length || !ticker) return list ?? [];
    const last = list[list.length - 1];
    return [
      ...list.slice(0, -1),
      {
        ...last,
        close: ticker.price,
        high: Math.max(last.high, ticker.price),
        low: Math.min(last.low, ticker.price),
      },
    ];
  }

  function flashOf(market: string): Flash | null {
    const f = flashes[market];
    return f && now - f.at < FLASH_MS + 1000 ? f : null;
  }

  return (
    <div className="fixed inset-0 overflow-hidden bg-black">
      <div
        className="absolute left-1/2 top-1/2 flex flex-col gap-3 bg-[#0b0b0d] p-4 text-white"
        style={{
          width: DESIGN_WIDTH,
          height: DESIGN_HEIGHT,
          transform: `translate(-50%, -50%) scale(${scale})`,
        }}
      >
        <div className="flex min-h-0 flex-1 gap-3">
          {/* 왼쪽: 메인 차트 + 차트 카드 6개 */}
          <div className="flex w-[1150px] shrink-0 flex-col gap-3">
            <MainCoinCard
              ticker={tickers[MAIN_COIN]}
              candles={liveCandles(MAIN_COIN)}
              flash={flashOf(MAIN_COIN)}
            />
            <div className="grid min-h-0 flex-1 grid-cols-3 grid-rows-2 gap-3">
              {CHART_COINS.map((market) => (
                <ChartCoinCard
                  key={market}
                  market={market}
                  ticker={tickers[market]}
                  candles={liveCandles(market)}
                  flash={flashOf(market)}
                />
              ))}
            </div>
          </div>

          {/* 오른쪽: 로고·시계, 이벤트 배너, 코인 목록 */}
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <BrandClock now={now} isOffline={isOffline} />
            <EventBanner events={events} now={now} />
            <div className="flex min-h-0 flex-1 flex-col gap-2">
              {LIST_COINS.map((market) => (
                <ListCoinRow
                  key={market}
                  market={market}
                  ticker={tickers[market]}
                  flash={flashOf(market)}
                />
              ))}
            </div>
          </div>
        </div>

        <NewsTicker items={news} now={now} />
      </div>
    </div>
  );
}

// ───────── 하위 컴포넌트 ─────────

function CoinBadge({ symbol, size }: { symbol: string; size: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: COIN_COLORS[symbol] ?? "#f37321",
      }}
    >
      {symbol.slice(0, 1)}
    </span>
  );
}

// 가격이 바뀐 순간 배경이 잠깐 빨강/파랑으로 번쩍인다. key를 바꿔 애니메이션을 다시 시작시킨다.
function FlashPrice({
  ticker,
  flash,
  className,
}: {
  ticker: CoinTicker | undefined;
  flash: Flash | null;
  className: string;
}) {
  if (!ticker) return <span className={`${className} text-slate-600`}>-</span>;
  return (
    <span
      key={flash?.at ?? "static"}
      className={`${className} ${changeColor(ticker.changeRate)} rounded-md px-1 -mx-1 ${
        flash ? (flash.dir === "up" ? "price-flash-up" : "price-flash-down") : ""
      }`}
    >
      {formatKrwPrice(ticker.price)}
      <span className="ml-1 text-[0.7em]">원</span>
    </span>
  );
}

function ChangeText({ ticker, className }: { ticker: CoinTicker | undefined; className: string }) {
  if (!ticker) return null;
  return (
    <span className={`${className} ${changeColor(ticker.changeRate)}`}>
      {changeArrow(ticker.changeRate)} {formatSignedPrice(ticker.changePrice)}원 (
      {formatChangeRate(ticker.changeRate)})
    </span>
  );
}

function MainCoinCard({
  ticker,
  candles,
  flash,
}: {
  ticker: CoinTicker | undefined;
  candles: Candle[];
  flash: Flash | null;
}) {
  const symbol = MAIN_COIN.replace("KRW-", "");
  return (
    <div className="flex h-[560px] shrink-0 flex-col rounded-2xl border-2 border-[#f37321] bg-[#141416] px-7 pb-3 pt-5 shadow-[0_0_24px_rgba(243,115,33,0.35)]">
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3">
            <CoinBadge symbol={symbol} size={44} />
            <span className="text-[40px] font-bold leading-none">
              {ticker?.koreanName ?? "비트코인"}
            </span>
            <span className="text-2xl text-slate-300">{symbol}/KRW</span>
          </div>
          <FlashPrice ticker={ticker} flash={flash} className="text-[60px] font-bold leading-tight" />
        </div>
        <div className="flex flex-col items-end gap-3 pt-2">
          <ChangeText ticker={ticker} className="text-[28px] font-semibold" />
          {ticker && (
            <div className="flex gap-6 rounded-lg bg-[#26272b] px-5 py-2 text-xl text-slate-300">
              <span>
                고 <span className="ml-2 text-[#f75467]">{formatKrwPrice(ticker.high)}</span>
              </span>
              <span>
                저 <span className="ml-2 text-[#4d9fff]">{formatKrwPrice(ticker.low)}</span>
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="mt-2 min-h-0 flex-1">
        <CandleChart candles={candles} visibleCount={MAIN_CANDLE_COUNT} detailed />
      </div>
    </div>
  );
}

function ChartCoinCard({
  market,
  ticker,
  candles,
  flash,
}: {
  market: string;
  ticker: CoinTicker | undefined;
  candles: Candle[];
  flash: Flash | null;
}) {
  const symbol = market.replace("KRW-", "");
  return (
    <div className="flex min-h-0 flex-col rounded-2xl bg-[#141416] px-4 pb-2 pt-3">
      <div className="flex items-center gap-2">
        <CoinBadge symbol={symbol} size={24} />
        <span className="truncate text-xl font-bold">{ticker?.koreanName ?? symbol}</span>
        <span className="text-sm text-slate-400">{symbol}/KRW</span>
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <FlashPrice ticker={ticker} flash={flash} className="text-[28px] font-bold" />
        {ticker && (
          <span className={`text-base font-semibold ${changeColor(ticker.changeRate)}`}>
            {changeArrow(ticker.changeRate)} {formatChangeRate(ticker.changeRate)}
          </span>
        )}
      </div>
      <div className="min-h-0 flex-1">
        <CandleChart candles={candles} />
      </div>
    </div>
  );
}

function ListCoinRow({
  market,
  ticker,
  flash,
}: {
  market: string;
  ticker: CoinTicker | undefined;
  flash: Flash | null;
}) {
  const symbol = market.replace("KRW-", "");
  return (
    <div className="flex min-h-0 flex-1 items-center justify-between rounded-xl bg-[#1c1d21] px-5">
      <div className="flex min-w-0 flex-col">
        <div className="flex items-center gap-2">
          <CoinBadge symbol={symbol} size={22} />
          <span className="truncate text-xl font-bold">{ticker?.koreanName ?? symbol}</span>
          <span className="text-sm text-slate-400">{symbol}/KRW</span>
        </div>
        <FlashPrice ticker={ticker} flash={flash} className="text-[28px] font-bold leading-tight" />
      </div>
      {ticker && (
        <div className="flex flex-col items-end gap-1">
          <span className={`text-xl font-semibold ${changeColor(ticker.changeRate)}`}>
            {changeArrow(ticker.changeRate)} {formatSignedPrice(ticker.changePrice)} (
            {formatChangeRate(ticker.changeRate)})
          </span>
          <span className="text-base text-slate-400">
            고 {formatKrwPrice(ticker.high)} | 저 {formatKrwPrice(ticker.low)}
          </span>
        </div>
      )}
    </div>
  );
}

function BrandClock({ now, isOffline }: { now: number; isOffline: boolean }) {
  const date = new Date(now);
  const hasTime = now > 0; // 서버 렌더링 중에는 시각을 비워 둔다
  const dateText = !hasTime ? "" : date.toLocaleDateString("ko-KR", {
    month: "2-digit",
    day: "2-digit",
    weekday: "long",
    timeZone: "Asia/Seoul",
  });
  const timeText = !hasTime ? "--:--" : date.toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Seoul",
  });

  return (
    <div className="flex h-[96px] shrink-0 items-center justify-between rounded-2xl bg-[#141416] px-6">
      <div className="rounded-xl bg-white px-4 py-2">
        <Image src="/bithumb-logo.png" alt="빗썸" width={481} height={211} priority className="h-11 w-auto" />
      </div>
      <div className="flex flex-col items-end">
        <span className="text-lg text-slate-400">
          {isOffline && <span className="mr-2 text-[#f75467]">● 시세 연결 재시도 중</span>}
          {dateText}
        </span>
        <span className="font-mono text-[44px] font-bold leading-none">{timeText}</span>
      </div>
    </div>
  );
}

function EventBanner({ events, now }: { events: BoardEvent[]; now: number }) {
  // 시계 값으로 현재 보여줄 이벤트를 정하므로 별도 타이머가 필요 없다.
  const index = events.length > 0 ? Math.floor(now / EVENT_ROTATE_MS) % events.length : 0;
  const event = events[index];

  return (
    <div className="relative h-[270px] shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-[#f37321] to-[#c2410c]">
      <span className="absolute left-5 top-4 z-10 rounded-full bg-black/40 px-3 py-1 text-base font-bold">
        🎁 빗썸 이벤트
      </span>

      {event ? (
        <div key={event.id} className="event-fade-in absolute inset-0">
          {event.imageUrl && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- 운영자가 올린 외부 URL 이미지라 next/image 대신 일반 img를 쓴다 */}
              <img src={event.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
            </>
          )}
          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1 px-6 pb-5">
            <span className="text-[34px] font-bold leading-tight drop-shadow">{event.title}</span>
            {event.description && (
              <span className="line-clamp-2 text-xl text-white/90">{event.description}</span>
            )}
            {event.period && (
              <span className="text-lg font-semibold text-white/80">기간 {event.period}</span>
            )}
          </div>
        </div>
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
          <span className="text-[32px] font-bold">빗썸 라운지에 오신 것을 환영합니다</span>
          <span className="text-xl text-white/85">진행 중인 이벤트는 직원에게 문의해주세요</span>
        </div>
      )}

      {events.length > 1 && (
        <div className="absolute right-5 top-5 z-10 flex gap-1.5">
          {events.map((e, i) => (
            <span
              key={e.id}
              className={`h-2.5 rounded-full transition-all ${i === index ? "w-6 bg-white" : "w-2.5 bg-white/40"}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function NewsTicker({ items, now }: { items: NewsItem[]; now: number }) {
  // 내용을 두 번 이어 붙여 끊김 없이 왼쪽으로 흐르게 한다. 기사 수에 비례해 속도를 맞춘다.
  const duration = Math.max(40, items.length * 9);

  return (
    <div className="flex h-[60px] shrink-0 items-center overflow-hidden rounded-xl bg-[#141416]">
      <span className="flex h-full shrink-0 items-center gap-2 bg-[#e11d48] px-5 text-2xl font-bold">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-white" />
        뉴스 속보
      </span>
      <div className="relative min-w-0 flex-1 overflow-hidden">
        {items.length === 0 ? (
          <span className="px-6 text-xl text-slate-400">최신 코인 뉴스를 불러오는 중입니다…</span>
        ) : (
          <div className="news-marquee flex w-max" style={{ animationDuration: `${duration}s` }}>
            {[0, 1].map((copy) => (
              <div key={copy} className="flex shrink-0" aria-hidden={copy === 1}>
                {items.map((item) => (
                  <span key={`${copy}-${item.link}`} className="flex items-center gap-3 whitespace-nowrap px-8 text-[22px]">
                    <span className="rounded bg-[#26272b] px-2 py-0.5 text-base text-[#ff9a52]">
                      {item.source}
                    </span>
                    <span className="font-semibold">{item.title}</span>
                    <span className="text-base text-slate-500">{formatRelativeTime(item.publishedAt, now)}</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
