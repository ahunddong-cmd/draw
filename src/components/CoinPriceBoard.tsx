"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import CandleChart from "@/components/CandleChart";
import ChristmasLights from "@/components/ChristmasLights";
import CoinIcon from "@/components/CoinIcon";
import {
  DEFAULT_BOARD_CONFIG,
  LIST_COIN_COUNT,
  boardMarkets,
  changeArrow,
  changeColor,
  fetchDailyCandles,
  fetchKoreanNames,
  fetchNewListings,
  fetchTickers,
  fetchTopGainers,
  formatChangeRate,
  formatKrwPrice,
  formatSignedPrice,
  sortPressByDate,
  type BoardConfig,
  type BoardSkin,
  type Candle,
  type CoinTicker,
  type NewListing,
  type PressItem,
} from "@/lib/coin-board";

// 1920×1080 화면 기준으로 설계하고, 실제 화면 크기에 맞춰 통째로 확대/축소한다.
const DESIGN_WIDTH = 1920;
const DESIGN_HEIGHT = 1080;

const TICKER_INTERVAL_MS = 1000; // 현재가 갱신 주기
const CANDLE_INTERVAL_MS = 60 * 1000; // 일봉 차트 갱신 주기
const CONFIG_INTERVAL_MS = 5 * 60 * 1000; // 운영자 코인 구성 갱신 주기
const NEW_LISTING_INTERVAL_MS = 30 * 60 * 1000; // 신규 상장 목록 갱신 주기
const TOP_GAINER_INTERVAL_MS = 30 * 1000; // 급등 TOP 순위 갱신 주기
const LIST_ROTATE_MS = 10 * 1000; // 오른쪽 목록 교대 주기
const FLASH_MS = 700; // 가격 변동 시 깜빡임 유지 시간

// 빗썸 연결 상태 판단 기준. 한두 번 실패(순간 끊김)로 화면이 깜빡이지 않게 여유를 둔다.
const OFFLINE_AFTER_MS = 5 * 1000; // 이 시간 동안 계속 실패하면 "점검중"으로 표시
const NOTICE_AFTER_MS = 60 * 1000; // 이 시간 동안 계속 실패하면 차트 위에 점검 안내를 크게 띄움
const EMPTY_NAMES = new Map<string, string>(); // 한글 이름을 아직 못 받았을 때 (코인 기호로 대신 표시)

type ConnectionState = "connecting" | "live" | "down";

// 매일 이 시각(KST)에 화면을 새로고침해 새 배포를 반영하고, 오래 켜둔 브라우저의 메모리를 정리한다.
const DAILY_RELOAD_HOUR_KST = 4;
const RELOAD_RETRY_MS = 5 * 60 * 1000; // 새로고침 시점에 인터넷이 끊겨 있으면 이 간격으로 다시 시도

const MAIN_CANDLE_COUNT = 90; // 메인 차트에 보이는 일수
const MAIN_CANDLE_FETCH = 150; // 60일 이동평균을 첫 캔들부터 그리려고 더 받아 둔다
const CARD_CANDLE_COUNT = 60;

type Flash = { dir: "up" | "down"; at: number };
type ListMode = "main" | "new" | "gainers";
type ListItem = { market: string; listedAt?: string };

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

// 다음 새벽 새로고침 시각까지 남은 시간(ms). 한국은 서머타임이 없어 UTC+9로 계산한다.
function msUntilDailyReload(): number {
  const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
  const nowKst = new Date(Date.now() + KST_OFFSET_MS);
  const target = new Date(nowKst);
  target.setUTCHours(DAILY_RELOAD_HOUR_KST, 0, 0, 0);
  if (target <= nowKst) target.setUTCDate(target.getUTCDate() + 1);
  return target.getTime() - nowKst.getTime();
}

export default function CoinPriceBoard() {
  const scale = useSyncExternalStore(subscribeResize, getScale, () => 1);

  const [config, setConfig] = useState<BoardConfig>(DEFAULT_BOARD_CONFIG);
  const [names, setNames] = useState<Map<string, string> | null>(null);
  const [tickers, setTickers] = useState<Record<string, CoinTicker>>({});
  const [flashes, setFlashes] = useState<Record<string, Flash>>({});
  const [candles, setCandles] = useState<Record<string, Candle[]>>({});
  const [newListings, setNewListings] = useState<NewListing[]>([]);
  const [topGainers, setTopGainers] = useState<string[]>([]);
  // 서버 렌더링 시점엔 시각을 0으로 두고(시계 숨김), 브라우저에서 1초마다 갱신한다.
  // 서버와 브라우저의 시각 차이로 생기는 hydration 불일치를 막기 위함이다.
  const now = useSyncExternalStore(subscribeClock, getClock, () => 0);
  // 현재가를 마지막으로 정상 수신한 시각과, 연속 실패가 시작된 시각 (연결 상태 표시용)
  const [lastLiveAt, setLastLiveAt] = useState<number | null>(null);
  const [failingSince, setFailingSince] = useState<number | null>(null);
  // 깜빡임 방향을 정하려고 직전 현재가를 기억해 둔다 (화면에 그릴 값이 아니라 ref로 보관).
  const lastPricesRef = useRef<Record<string, number>>({});

  // ───── 라운지 운영용: 매일 새벽 자동 새로고침 ─────
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tryReload = async () => {
      try {
        // 인터넷이 끊긴 상태에서 새로고침하면 빈 화면이 되므로, 페이지를 받을 수 있을 때만 새로고침한다.
        const res = await fetch(window.location.href, { method: "HEAD", cache: "no-store" });
        if (res.ok) {
          window.location.reload();
          return;
        }
      } catch {
        // 연결 실패 → 아래에서 다시 시도
      }
      timer = setTimeout(tryReload, RELOAD_RETRY_MS);
    };
    timer = setTimeout(tryReload, msUntilDailyReload());
    return () => clearTimeout(timer);
  }, []);

  // ───── 라운지 운영용: 화면 꺼짐(절전·화면보호기) 방지 ─────
  useEffect(() => {
    if (!("wakeLock" in navigator)) return; // 지원하지 않는 브라우저는 OS 설정에 맡긴다
    let lock: WakeLockSentinel | null = null;
    let released = false;
    const request = async () => {
      try {
        lock = await navigator.wakeLock.request("screen");
      } catch {
        // 탭이 백그라운드이거나 권한이 없으면 실패한다. 다시 보일 때 재시도한다.
      }
    };
    // 탭이 가려졌다 다시 보이면 브라우저가 잠금을 풀어 버리므로 다시 요청한다.
    const onVisible = () => {
      if (!released && document.visibilityState === "visible") request();
    };
    request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      released = true;
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => {});
    };
  }, []);

  // 운영자가 관리 화면에서 바꾼 코인 구성 (실패하면 기본 구성 유지)
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch("/api/coin-board/config", { cache: "no-store" });
        const data = (await res.json()) as { config?: BoardConfig };
        if (!cancelled && data.config) {
          // 내용이 같으면 상태를 바꾸지 않아 차트를 불필요하게 다시 받지 않는다.
          setConfig((prev) =>
            JSON.stringify(prev) === JSON.stringify(data.config) ? prev : data.config!,
          );
        }
      } catch {
        // 실패하면 현재 구성을 유지한다.
      }
    };
    load();
    const timer = setInterval(load, CONFIG_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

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

  // 최근 신규 상장 코인: 상장 목록은 자주 바뀌지 않으므로 30분마다 다시 계산한다.
  useEffect(() => {
    if (!names) return;
    let cancelled = false;
    const load = async () => {
      try {
        const list = await fetchNewListings(names, LIST_COIN_COUNT);
        if (!cancelled && list.length > 0) setNewListings(list);
      } catch {
        // 실패하면 이전 목록을 유지한다.
      }
    };
    load();
    const timer = setInterval(load, NEW_LISTING_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [names]);

  // 급등 TOP: 전체 원화 마켓 시세로 30초마다 순위를 다시 매긴다.
  useEffect(() => {
    if (!names) return;
    let cancelled = false;
    const load = async () => {
      try {
        const list = await fetchTopGainers(names, LIST_COIN_COUNT);
        if (!cancelled) {
          setTopGainers((prev) => (prev.join() === list.join() ? prev : list));
        }
      } catch {
        // 실패하면 이전 순위를 유지한다.
      }
    };
    load();
    const timer = setInterval(load, TOP_GAINER_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [names]);

  // 연결 상태: 5초 넘게 계속 실패하면 "점검중", 1분 넘으면 점검 안내까지 띄운다.
  // 시작하자마자 실패해도 첫 실패 시각부터 세므로, 점검 중에 켜도 같은 기준으로 표시된다.
  const failingFor = failingSince !== null && now > 0 ? now - failingSince : 0;
  const connection: ConnectionState =
    failingFor >= OFFLINE_AFTER_MS ? "down" : lastLiveAt !== null ? "live" : "connecting";
  const showMaintenanceNotice = failingFor >= NOTICE_AFTER_MS;
  const lights = SKIN_LIGHTS[config.skin]; // 스킨별 테두리 전구 (기본 스킨은 없음)

  // 1초마다 시세를 받을 마켓: 운영자 구성 코인 + 신규 상장 + 급등 TOP
  const tickerMarketsKey = [
    ...new Set([
      ...boardMarkets(config),
      ...newListings.map((l) => l.market),
      ...topGainers,
    ]),
  ].join(",");

  // 현재가: 1초마다 갱신하고, 직전 가격과 비교해 오르면 빨강·내리면 파랑으로 깜빡인다.
  // 한글 이름 목록을 아직 못 받았어도(점검 중 시작 등) 시세는 먼저 받아 연결 상태를 판단한다.
  useEffect(() => {
    let cancelled = false;
    const markets = tickerMarketsKey.split(",");
    const nameMap = names ?? EMPTY_NAMES;
    const load = async () => {
      try {
        const list = await fetchTickers(markets, nameMap);
        // 점검 중 빈 응답이 정상(200)으로 오는 경우도 실패로 본다. 마지막 정상 가격은 지우지 않는다.
        if (list.length === 0) throw new Error("빈 시세 응답");
        if (cancelled) return;
        setLastLiveAt(Date.now());
        setFailingSince(null);
        const changed: Record<string, Flash> = {};
        for (const t of list) {
          const before = lastPricesRef.current[t.market];
          if (before !== undefined && before !== t.price) {
            changed[t.market] = { dir: t.price > before ? "up" : "down", at: Date.now() };
          }
          lastPricesRef.current[t.market] = t.price;
        }
        if (Object.keys(changed).length > 0) setFlashes((f) => ({ ...f, ...changed }));
        // 일부 코인만 온 경우에도 빠진 코인의 마지막 가격은 남겨 둔다.
        setTickers((prev) => ({ ...prev, ...Object.fromEntries(list.map((t) => [t.market, t])) }));
      } catch {
        if (!cancelled) setFailingSince((prev) => prev ?? Date.now());
      }
    };
    load();
    const timer = setInterval(load, TICKER_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [names, tickerMarketsKey]);

  // 일봉 차트: 메인 + 카드 코인들을 1분마다 다시 받는다. 구성이 바뀌면 바로 다시 받는다.
  const chartMarketsKey = [config.mainCoin, ...config.chartCoins].join(",");
  useEffect(() => {
    let cancelled = false;
    const [main, ...cards] = chartMarketsKey.split(",");
    const load = async () => {
      const targets = [
        { market: main, count: MAIN_CANDLE_FETCH },
        ...cards.map((market) => ({ market, count: CARD_CANDLE_COUNT })),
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
  }, [chartMarketsKey]);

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

  // 오른쪽 목록은 10초마다 주요 코인 → 신규 상장 → 급등 TOP 순으로 돌아간다.
  // 데이터를 아직 못 받은 목록은 건너뛴다.
  const listModes: { mode: ListMode; label: string; items: ListItem[] }[] = [
    { mode: "main", label: "주요 코인", items: config.listCoins.map((market) => ({ market })) },
    { mode: "new", label: "🆕 신규 상장", items: newListings },
    { mode: "gainers", label: "🔥 급등 TOP", items: topGainers.map((market) => ({ market })) },
  ];
  const availableModes = listModes.filter((m) => m.items.length > 0);
  const current = availableModes[Math.floor(now / LIST_ROTATE_MS) % availableModes.length];

  return (
    // 라운지 화면에 마우스 커서가 남아 보이지 않도록 숨긴다.
    <div className="fixed inset-0 cursor-none overflow-hidden bg-black">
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
              market={config.mainCoin}
              icons={config.icons}
              ticker={tickers[config.mainCoin]}
              candles={liveCandles(config.mainCoin)}
              flash={flashOf(config.mainCoin)}
            />
            <div className="grid min-h-0 flex-1 grid-cols-3 grid-rows-2 gap-3">
              {config.chartCoins.map((market) => (
                <ChartCoinCard
                  key={market}
                  market={market}
                  icons={config.icons}
                  ticker={tickers[market]}
                  candles={liveCandles(market)}
                  flash={flashOf(market)}
                />
              ))}
            </div>
          </div>

          {/* 오른쪽: 날짜·시간·로고, 교대로 바뀌는 코인 목록 */}
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <BrandClock now={now} skin={config.skin} />
            <div className="flex h-12 shrink-0 items-center gap-2">
              {availableModes.map((m) => (
                <ListTab key={m.mode} active={m.mode === current.mode} label={m.label} />
              ))}
              {/* 탭 줄 오른쪽 끝: 실시간 시세면 초록 LIVE, 연결이 끊기거나 점검 중이면 회색 점검중 */}
              <span className="ml-auto">
                <ConnectionBadge state={connection} />
              </span>
            </div>
            <div key={current.mode} className="list-fade-in flex min-h-0 flex-1 flex-col gap-2">
              {current.items.map(({ market, listedAt }, i) => (
                <ListCoinRow
                  key={market}
                  market={market}
                  icons={config.icons}
                  ticker={tickers[market]}
                  flash={flashOf(market)}
                  listedAt={listedAt}
                  rank={current.mode === "gainers" ? i + 1 : undefined}
                />
              ))}
            </div>
          </div>
        </div>

        <PressTicker items={sortPressByDate(config.press)} />

        {/* 1분 넘게 시세를 못 받으면 메인 차트 위에 몇 시 기준 시세인지 작게 알린다 */}
        {showMaintenanceNotice && <MaintenanceNotice lastLiveAt={lastLiveAt} />}

        {/* 비트코인 카드처럼 시세판 전체를 두르는 오렌지색 테두리 (화면 끝이라 빛은 안쪽으로) */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-[3px] z-10 rounded-2xl border-2 border-[#f37321] shadow-[inset_0_0_24px_rgba(243,115,33,0.35),0_0_12px_rgba(243,115,33,0.35)]"
        />

        {/* 크리스마스 스킨일 때만 화면 테두리 전구 장식 */}
        {lights && <ChristmasLights colors={lights.colors} wire={lights.wire} />}
      </div>
    </div>
  );
}

// ───────── 하위 컴포넌트 ─────────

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
  market,
  icons,
  ticker,
  candles,
  flash,
}: {
  market: string;
  icons: Record<string, string>;
  ticker: CoinTicker | undefined;
  candles: Candle[];
  flash: Flash | null;
}) {
  const symbol = market.replace("KRW-", "");
  return (
    <div className="flex h-[560px] shrink-0 flex-col rounded-2xl border-2 border-[#f37321] bg-[#141416] px-7 pb-3 pt-5 shadow-[0_0_24px_rgba(243,115,33,0.35)]">
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3">
            {/* 카드는 평면 그대로 두고 아이콘만 입체 동전으로 */}
            <Coin3D symbol={symbol} size={48} icons={icons} />
            <span className="text-[40px] font-bold leading-none">{ticker?.koreanName ?? symbol}</span>
            <span className="text-[26px] text-slate-300">{symbol}/KRW</span>
          </div>
          <FlashPrice ticker={ticker} flash={flash} className="text-[64px] font-bold leading-tight" />
        </div>
        <div className="flex flex-col items-end gap-3 pt-2">
          <ChangeText ticker={ticker} className="text-[30px] font-semibold" />
          {ticker && (
            <div className="flex gap-6 rounded-lg bg-[#26272b] px-5 py-2 text-2xl text-slate-300">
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
      <div className="relative mt-2 min-h-0 flex-1">
        {/* 강남점 시세판처럼 차트 뒤에 비스듬한 빗썸 영문 로고 워터마크 (왼쪽 아래 b자가 날짜축에 잘리지 않게 위로 올림) */}
        <Image
          src="/bithumb-logo-en-white.webp"
          alt=""
          width={2000}
          height={469}
          loading="eager" // 고정 화면이라 늦게 불러올 이유가 없고, 축소·회전된 상태에서 지연 로딩이 안 걸리는 경우를 막는다
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-[calc(50%-70px)] w-[640px] max-w-none -translate-x-1/2 -translate-y-1/2 -rotate-[25deg] select-none opacity-[0.07]"
        />
        <div className="relative h-full">
          <CandleChart candles={candles} visibleCount={MAIN_CANDLE_COUNT} detailed />
        </div>
      </div>
    </div>
  );
}

// 두께가 있는 동전이 천천히 회전하는 3D 아이콘. 앞뒷면은 코인 아이콘, 사이는 테두리 색 원판을 겹쳐 두께를 낸다.
const COIN_THICKNESS = 6;
function Coin3D({ symbol, size, icons }: { symbol: string; size: number; icons: Record<string, string> }) {
  const half = COIN_THICKNESS / 2;
  return (
    <span className="coin-3d inline-block shrink-0" style={{ width: size, height: size }}>
      <span className="coin-3d-spin block">
        {Array.from({ length: COIN_THICKNESS + 1 }, (_, i) => (
          <span
            key={i}
            className="block bg-[#b8650c]"
            style={{ transform: `translateZ(${i - half}px)` }}
          />
        ))}
        <span className="coin-3d-face block" style={{ transform: `translateZ(${half + 0.5}px)` }}>
          <CoinIcon symbol={symbol} size={size} icons={icons} />
        </span>
        <span
          className="coin-3d-face block"
          style={{ transform: `rotateY(180deg) translateZ(${half + 0.5}px)` }}
        >
          <CoinIcon symbol={symbol} size={size} icons={icons} />
        </span>
      </span>
    </span>
  );
}

function ChartCoinCard({
  market,
  icons,
  ticker,
  candles,
  flash,
}: {
  market: string;
  icons: Record<string, string>;
  ticker: CoinTicker | undefined;
  candles: Candle[];
  flash: Flash | null;
}) {
  const symbol = market.replace("KRW-", "");
  return (
    <div className="flex min-h-0 flex-col rounded-2xl bg-[#141416] px-4 pb-2 pt-3">
      {/* 윗줄: 코인명 | 등락 금액, 아랫줄: 현재가 | 등락률 (비트코인 카드처럼 금액과 % 를 함께 보여 준다) */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <CoinIcon symbol={symbol} size={30} icons={icons} />
          <span className="truncate text-2xl font-bold">{ticker?.koreanName ?? symbol}</span>
          <span className="shrink-0 text-lg text-slate-400">{symbol}</span>
        </div>
        {ticker && (
          <span className={`shrink-0 text-2xl font-semibold ${changeColor(ticker.changeRate)}`}>
            {changeArrow(ticker.changeRate)} {formatSignedPrice(ticker.changePrice)}원
          </span>
        )}
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <FlashPrice ticker={ticker} flash={flash} className="text-[32px] font-bold" />
        {ticker && (
          <span className={`shrink-0 text-2xl font-semibold ${changeColor(ticker.changeRate)}`}>
            ({formatChangeRate(ticker.changeRate)})
          </span>
        )}
      </div>
      <div className="min-h-0 flex-1">
        <CandleChart candles={candles} />
      </div>
    </div>
  );
}

function ListTab({ active, label }: { active: boolean; label: string }) {
  return (
    <span
      className={`rounded-full px-5 py-1.5 text-2xl font-bold transition-colors ${
        active ? "bg-[#f37321] text-white" : "bg-[#1c1d21] text-slate-500"
      }`}
    >
      {label}
    </span>
  );
}

function ListCoinRow({
  market,
  icons,
  ticker,
  flash,
  listedAt,
  rank,
}: {
  market: string;
  icons: Record<string, string>;
  ticker: CoinTicker | undefined;
  flash: Flash | null;
  listedAt?: string; // 신규 상장 목록일 때만 상장일 표시
  rank?: number; // 급등 TOP 목록일 때만 순위 표시
}) {
  const symbol = market.replace("KRW-", "");
  return (
    <div className="flex min-h-0 flex-1 items-center justify-between gap-3 rounded-xl bg-[#1c1d21] px-5">
      <div className="flex min-w-0 items-center gap-3">
        {rank !== undefined && (
          <span className="w-8 shrink-0 text-center text-[28px] font-bold text-[#ff9a52]">{rank}</span>
        )}
        {/* 코인명과 현재가가 붙어 보이지 않도록 두 줄 사이를 띄운다 */}
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex items-center gap-2">
            <CoinIcon symbol={symbol} size={28} icons={icons} />
            <span className="truncate text-2xl font-bold">{ticker?.koreanName ?? symbol}</span>
            <span className="shrink-0 text-lg text-slate-400">{symbol}</span>
            {listedAt && (
              <span className="shrink-0 rounded bg-[#f37321]/20 px-2 py-0.5 text-lg font-semibold text-[#ff9a52]">
                {listedAt.slice(5).replace("-", ".")} 상장
              </span>
            )}
          </div>
          <FlashPrice ticker={ticker} flash={flash} className="text-[30px] font-bold leading-tight" />
        </div>
      </div>
      {ticker && (
        <div className="flex shrink-0 flex-col items-end gap-2">
          {/* 비트코인처럼 등락 금액과 등락률을 함께 표시 */}
          <ChangeText ticker={ticker} className="text-2xl font-semibold" />
          <span className="text-lg text-slate-400">
            고 {formatKrwPrice(ticker.high)} | 저 {formatKrwPrice(ticker.low)}
          </span>
        </div>
      )}
    </div>
  );
}

// 스킨별 오른쪽 위 로고 (모두 어두운 배경용 흰 글씨 로고)
// 2027 새해 로고는 모자 자리만큼 위가 높은 이미지라, 글자 크기가 다른 스킨과 같아 보이도록 더 높게 그린다.
const SKIN_LOGOS: Record<BoardSkin, { src: string; width: number; height: number; className: string }> = {
  default: { src: "/bithumb-logo-dark-bg.webp", width: 2000, height: 802, className: "h-32" },
  christmas: { src: "/bithumb-logo-christmas.webp", width: 1981, height: 793, className: "h-32" },
  newyear2027: { src: "/bithumb-logo-newyear-2027.webp", width: 2200, height: 1192, className: "h-[190px]" },
};

// 스킨별 테두리 전구 (없으면 전구 장식 없음): 전구 색 목록과 전선 색
const SKIN_LIGHTS: Partial<Record<BoardSkin, { colors: string[]; wire: string }>> = {
  christmas: { colors: ["#ff3b3b", "#ffd23f", "#3bdc68", "#4da3ff", "#ff8a2a", "#ff5fd2"], wire: "#1f4d2b" },
  newyear2027: { colors: ["#ffffff"], wire: "#6b7280" }, // 새해: 흰색 전구 + 은회색 전선
};

// 날짜·시간 전용 글꼴: 고정폭 글꼴은 가독성이 떨어져 굵은 한글 고딕체로 바꾼다.
// 빌드 때 외부(Google Fonts)에서 내려받지 않도록 기기에 설치된 시스템 글꼴을 순서대로 쓴다.
const CLOCK_FONT =
  "font-[Pretendard,'Malgun_Gothic','Apple_SD_Gothic_Neo','Noto_Sans_KR',Arial,sans-serif]";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

// 기기·브라우저의 지역 설정에 따라 표기가 달라지지 않도록 한국 시각을 직접 계산해 만든다.
// 예: "12월 11일 금요일", "09:25 AM"
function formatKstClock(now: number): { dateText: string; timeText: string; ampm: string } {
  const kst = new Date(now + KST_OFFSET_MS);
  const hour = kst.getUTCHours();
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return {
    dateText: `${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일 ${WEEKDAYS[kst.getUTCDay()]}요일`,
    timeText: `${String(hour12).padStart(2, "0")}:${String(kst.getUTCMinutes()).padStart(2, "0")}`,
    ampm: hour < 12 ? "AM" : "PM",
  };
}

function BrandClock({ now, skin }: { now: number; skin: BoardSkin }) {
  const logo = SKIN_LOGOS[skin];
  const hasTime = now > 0; // 서버 렌더링 중에는 시각을 비워 둔다
  const { dateText, timeText, ampm } = hasTime
    ? formatKstClock(now)
    : { dateText: "", timeText: "--:--", ampm: "" };

  return (
    <div className="flex h-[200px] shrink-0 items-center justify-between rounded-2xl bg-[#141416] px-8">
      {/* 왼쪽: 빗썸 로고, 오른쪽: 날짜·요일·시간 */}
      {/* 어두운 배경용 로고(흰 글씨)라 흰 상자 없이 시세판 배경 위에 바로 놓는다 */}
      <Image
        src={logo.src}
        alt="빗썸"
        width={logo.width}
        height={logo.height}
        priority
        className={`${logo.className} w-auto`}
      />
      <div className={`${CLOCK_FONT} flex flex-col items-end gap-1`}>
        <span className="text-[30px] font-medium text-slate-300">{dateText}</span>
        {/* 숫자 폭을 고정(tabular-nums)해 시각이 바뀔 때 글자가 좌우로 흔들리지 않게 한다 */}
        <span className="flex items-baseline gap-3 leading-none">
          <span className="text-[76px] font-extrabold tabular-nums tracking-tight">{timeText}</span>
          <span className="text-[34px] font-extrabold text-slate-300">{ampm}</span>
        </span>
      </div>
    </div>
  );
}

// 점검 안내: 손님이 멈춘 가격을 현재가로 오해하지 않도록 몇 시 기준 시세인지 함께 알린다.
function MaintenanceNotice({ lastLiveAt }: { lastLiveAt: number | null }) {
  const lastTime =
    lastLiveAt === null
      ? null
      : new Date(lastLiveAt).toLocaleTimeString("ko-KR", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: "Asia/Seoul",
        });
  // 차트를 가리지 않도록 메인 차트 오른쪽 위(고·저 표시 아래)에 한 줄로 작게 띄운다.
  return (
    <div className="pointer-events-none absolute left-4 top-[172px] z-30 flex w-[1150px] justify-end pr-8">
      <span className="flex items-center gap-2 rounded-full border border-slate-500/60 bg-[#0b0b0d]/85 px-4 py-1.5 text-[20px] text-slate-300">
        <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
        {lastTime ? `빗썸 점검 중 · ${lastTime} 기준 시세` : "빗썸 점검 중 · 시세를 아직 불러오지 못했습니다"}
      </span>
    </div>
  );
}

function ConnectionBadge({ state }: { state: ConnectionState }) {
  const isLive = state !== "down";
  return (
    <span
      // 첫 연결 전에는 자리만 잡아 두고 숨겨서, 상태가 나타날 때 로고·시계 위치가 흔들리지 않게 한다
      className={`flex items-center gap-2 rounded-full border-2 px-4 py-1.5 text-[24px] font-bold leading-none ${
        state === "connecting" ? "invisible" : ""
      } ${isLive ? "border-[#22c55e]/60 bg-[#22c55e]/15 text-[#4ade80]" : "border-slate-500/60 bg-slate-500/15 text-slate-400"}`}
    >
      <span
        className={`h-3 w-3 rounded-full ${isLive ? "animate-pulse bg-[#4ade80] shadow-[0_0_10px_#4ade80]" : "bg-slate-500"}`}
      />
      {isLive ? "LIVE" : "점검중"}
    </span>
  );
}

function PressTicker({ items }: { items: PressItem[] }) {
  // 내용을 두 번 이어 붙여 끊김 없이 왼쪽으로 흐르게 한다. 보도자료 수에 비례해 속도를 맞춘다.
  const duration = Math.max(40, items.length * 10);

  return (
    <div className="flex h-[64px] shrink-0 items-center overflow-hidden rounded-xl bg-[#141416]">
      <span className="flex h-full shrink-0 items-center bg-[#e11d48] px-5 text-[26px] font-bold">
        보도자료
      </span>
      <div className="relative min-w-0 flex-1 overflow-hidden">
        {items.length === 0 ? (
          // 보도자료를 못 받아와도 띠가 비어 보이지 않게 환영 문구를 둔다.
          <span className="px-6 text-2xl text-slate-300">빗썸라운지에 오신 것을 환영합니다</span>
        ) : (
          <div className="news-marquee flex w-max" style={{ animationDuration: `${duration}s` }}>
            {[0, 1].map((copy) => (
              <div key={copy} className="flex shrink-0" aria-hidden={copy === 1}>
                {items.map((item) => (
                  <span key={`${copy}-${item.id}`} className="flex items-center gap-3 whitespace-nowrap px-8 text-[26px]">
                    <span className="rounded bg-[#26272b] px-2 py-0.5 text-xl text-[#ff9a52]">
                      {item.date.slice(5).replace("-", ".")}
                    </span>
                    <span className="font-semibold">{item.title}</span>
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
