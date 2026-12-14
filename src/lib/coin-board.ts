// 빗썸 공개 시세 API(v1). 인증이 필요 없고 CORS를 허용하므로 브라우저에서 바로 호출한다.
const API_BASE = "https://api.bithumb.com/v1";

// 현황판 구성 (빗썸라운지 강남점 시세판과 동일한 배치)
// - 메인: 왼쪽 위 큰 차트 1개
// - 차트 카드: 메인 아래 6개
// - 목록: 오른쪽 7개
// 운영자가 /coin-board/settings 에서 바꿀 수 있고, 저장된 값이 없으면 아래 기본값을 쓴다.
export const CHART_COIN_COUNT = 6;
export const LIST_COIN_COUNT = 7;

export type BoardConfig = {
  mainCoin: string; // 예: "KRW-BTC"
  chartCoins: string[]; // 6개
  listCoins: string[]; // 7개
  icons: Record<string, string>; // 심볼 → 운영자가 올린 아이콘 URL (빗썸 기본 아이콘이 없는 코인용)
  press: PressItem[]; // 하단 흐름띠에 보여줄 빗썸 보도자료 (운영자가 직접 입력, 최대 8개)
  skin: BoardSkin; // 화면 스킨 (기본 / 크리스마스 / 2027 새해)
};

// ───────── 화면 스킨 ─────────
// 기본: 빗썸 기본 로고, 장식 없음
// 크리스마스: 산타 모자 로고 + 테두리 색색 트리 전구
// 2027 새해(양의 해): 양머리 모자 로고 + 테두리 흰색 전구

export type BoardSkin = "default" | "christmas" | "newyear2027";
const SKIN_VALUES: BoardSkin[] = ["default", "christmas", "newyear2027"];

export const BOARD_SKINS: { value: BoardSkin; label: string; description: string; logo: string }[] = [
  { value: "default", label: "기본 스킨", description: "빗썸 기본 로고, 장식 없음", logo: "/bithumb-logo-dark-bg.webp" },
  {
    value: "christmas",
    label: "크리스마스 스킨",
    description: "산타 모자 로고 + 화면 테두리 트리 전구",
    logo: "/bithumb-logo-christmas.webp",
  },
  {
    value: "newyear2027",
    label: "2027 새해 스킨",
    description: "양머리 모자 로고 + 화면 테두리 흰색 전구",
    logo: "/bithumb-logo-newyear-2027.webp",
  },
];

// ───────── 빗썸 보도자료 ─────────
// 보도자료 사이트(feed.bithumb.com)는 봇 차단이 걸려 있어 자동으로 가져오지 않고,
// 운영자가 관리 화면에서 제목·날짜를 입력한다.

export const MAX_PRESS_ITEMS = 8;
export const MAX_PRESS_TITLE_LENGTH = 120;

export type PressItem = {
  id: string;
  title: string;
  date: string; // 배포일 "YYYY-MM-DD"
};

// 저장된 보도자료가 없을 때 쓰는 기본값 (2026-12-04 기준 빗썸 보도자료 페이지의 최신 8건)
const DEFAULT_PRESS: PressItem[] = [
  ["2026-12-03", "빗썸, AI-Native 기업 도약 청사진 알리는 ‘AI 비전 선언’ 발표"],
  ["2026-11-30", "AI 투자정보 서비스 '빗썸 AI' PC 버전 출시...투자 정보 접근성 강화"],
  ["2026-11-25", "빗썸, NHN페이코와 ‘더블적립 카드’ 선보여…일상 결제에 비트코인 혜택 더한다"],
  ["2026-11-24", "빗썸, 고객만족도 1위 기념 ‘다시 오신 고객님께 드리는 100% 당첨 랜덤박스’ 이벤트 진행"],
  ["2026-11-18", "빗썸, 지자체 기부하면 추가 리워드 제공하는 ‘고향사랑 기부 이벤트’ 진행"],
  ["2026-11-10", "빗썸, 국가고객만족도(NCSI) 디지털자산거래소 부문 업계 최초 1위 수상"],
  ["2026-11-09", "빗썸, 2026 국회 입법박람회 참가… 국가 및 지자체의 보이스피싱 예방 교육 책무 제안"],
  ["2026-11-05", "빗썸, 11번가 ‘그랜드십일절’ 제휴 이벤트…최대 100만 포인트 제공"],
].map(([date, title], i) => ({ id: `default-${i + 1}`, date, title }));

export function createEmptyPress(): PressItem {
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    title: "",
    date: "",
  };
}

// 화면에는 최신 날짜부터 보여준다.
export function sortPressByDate(items: PressItem[]): PressItem[] {
  return [...items].sort((a, b) => b.date.localeCompare(a.date));
}

export const DEFAULT_BOARD_CONFIG: BoardConfig = {
  mainCoin: "KRW-BTC",
  chartCoins: ["KRW-ETH", "KRW-BNB", "KRW-XRP", "KRW-TRX", "KRW-SOL", "KRW-DOGE"],
  listCoins: ["KRW-USDT", "KRW-WLD", "KRW-ADA", "KRW-PENGU", "KRW-SHIB", "KRW-PEPE", "KRW-XLM"],
  icons: {},
  press: DEFAULT_PRESS,
  skin: "default",
};

const MARKET_PATTERN = /^KRW-[A-Z0-9]{1,15}$/;
const SYMBOL_PATTERN = /^[A-Z0-9]{1,15}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const PRESS_ID_PATTERN = /^[a-z0-9-]{1,40}$/;

// 보도자료 목록 정리: 제목이 비었거나 날짜 형식이 틀린 항목은 버리고, 최대 8개만 남긴다.
// 아직 보도자료를 한 번도 저장하지 않은 설정(press 없음)이면 기본값을 쓴다.
function normalizePress(raw: unknown): PressItem[] {
  if (!Array.isArray(raw)) return DEFAULT_PRESS;
  return raw
    .filter(
      (p): p is PressItem =>
        p !== null &&
        typeof p === "object" &&
        typeof p.title === "string" &&
        p.title.trim() !== "" &&
        typeof p.date === "string" &&
        DATE_PATTERN.test(p.date) &&
        typeof p.id === "string" &&
        PRESS_ID_PATTERN.test(p.id),
    )
    .slice(0, MAX_PRESS_ITEMS)
    .map((p) => ({ id: p.id, date: p.date, title: p.title.trim().slice(0, MAX_PRESS_TITLE_LENGTH) }));
}

// 저장된 설정이나 요청 본문을 믿지 않고 형식을 맞춘다. 개수가 모자라거나 형식이 틀리면 기본값을 쓴다.
export function normalizeBoardConfig(raw: unknown): BoardConfig {
  const value = (raw ?? {}) as Partial<BoardConfig>;
  const isMarket = (m: unknown): m is string => typeof m === "string" && MARKET_PATTERN.test(m);
  const pickList = (list: unknown, count: number, fallback: string[]) =>
    Array.isArray(list) && list.length === count && list.every(isMarket) ? list : fallback;

  const icons: Record<string, string> = {};
  if (value.icons && typeof value.icons === "object") {
    for (const [symbol, url] of Object.entries(value.icons)) {
      if (SYMBOL_PATTERN.test(symbol) && typeof url === "string" && url.startsWith("https://")) {
        icons[symbol] = url;
      }
    }
  }

  return {
    mainCoin: isMarket(value.mainCoin) ? value.mainCoin : DEFAULT_BOARD_CONFIG.mainCoin,
    chartCoins: pickList(value.chartCoins, CHART_COIN_COUNT, DEFAULT_BOARD_CONFIG.chartCoins),
    listCoins: pickList(value.listCoins, LIST_COIN_COUNT, DEFAULT_BOARD_CONFIG.listCoins),
    icons,
    press: normalizePress(value.press),
    skin: SKIN_VALUES.includes(value.skin as BoardSkin) ? (value.skin as BoardSkin) : "default",
  };
}

export function boardMarkets(config: BoardConfig): string[] {
  return [...new Set([config.mainCoin, ...config.chartCoins, ...config.listCoins])];
}

// 코인 아이콘: 운영자가 올린 아이콘 → 빗썸 공식 이미지 서버 순으로 쓴다.
// 빗썸 서버에 없는 코인은 이미지 로딩이 실패하고, 화면에서는 글자 배지로 대신한다.
export function coinIconUrl(symbol: string, icons: Record<string, string>): string {
  return icons[symbol] ?? `https://content.bithumb.com/resources/img/coin/${symbol}.png`;
}

export type CoinTicker = {
  market: string;
  symbol: string; // 예: "BTC"
  koreanName: string;
  price: number;
  changeRate: number; // 전일 종가 대비 등락률 (부호 포함, 0.0145 = 1.45%)
  changePrice: number; // 전일 종가 대비 등락폭 (부호 포함)
  high: number;
  low: number;
  tradeAmount24h: number; // 24시간 누적 거래대금 (원)
};

export type Candle = {
  time: string; // KST 기준 "YYYY-MM-DD"
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number; // 거래대금 (원)
};

type RawMarket = { market: string; korean_name: string };

type RawTicker = {
  market: string;
  trade_price: number;
  signed_change_rate: number;
  signed_change_price: number;
  high_price: number;
  low_price: number;
  acc_trade_price_24h: number;
};

type RawCandle = {
  candle_date_time_kst: string;
  opening_price: number;
  high_price: number;
  low_price: number;
  trade_price: number;
  candle_acc_trade_price: number;
};

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { signal, cache: "no-store" });
  if (!res.ok) throw new Error(`빗썸 API 오류 (${res.status}) ${path}`);
  return (await res.json()) as T;
}

// 원화 마켓의 한글 이름표. 이름은 거의 바뀌지 않으므로 처음 한 번만 불러온다.
export async function fetchKoreanNames(signal?: AbortSignal): Promise<Map<string, string>> {
  const data = await getJson<RawMarket[]>("/market/all?isDetails=false", signal);
  return new Map(data.map((m) => [m.market, m.korean_name]));
}

export type NewListing = {
  market: string;
  listedAt: string; // 첫 거래일 (KST, "YYYY-MM-DD")
};

// 빗썸 API는 상장일을 따로 주지 않는다. 대신 마켓 목록이 대체로 상장 순서(오래된 것 먼저)라서
// 목록 끝쪽 후보들의 "첫 일봉 날짜"를 상장일로 보고, 최근 것부터 골라낸다.
// (재상장 코인 때문에 목록 순서가 완전히 정확하진 않아 후보를 넉넉히 본다.)
const NEW_LISTING_CANDIDATES = 30;
const CANDLE_HISTORY_LIMIT = 200; // 일봉 1회 최대 조회 수. 이만큼 꽉 차면 오래된 코인으로 본다.

export async function fetchNewListings(
  names: Map<string, string>,
  limit: number,
  signal?: AbortSignal,
): Promise<NewListing[]> {
  const candidates = [...names.keys()]
    .filter((m) => m.startsWith("KRW-"))
    .slice(-NEW_LISTING_CANDIDATES);

  const results = await Promise.allSettled(
    candidates.map(async (market) => {
      const candles = await getJson<RawCandle[]>(
        `/candles/days?market=${market}&count=${CANDLE_HISTORY_LIMIT}`,
        signal,
      );
      if (candles.length === 0 || candles.length >= CANDLE_HISTORY_LIMIT) return null;
      // 최신순으로 오므로 마지막 캔들이 첫 거래일이다.
      return { market, listedAt: candles[candles.length - 1].candle_date_time_kst.slice(0, 10) };
    }),
  );

  return results
    .flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : []))
    .sort((a, b) => b.listedAt.localeCompare(a.listedAt))
    .slice(0, limit);
}

// 한 번의 ticker 요청에 담을 마켓 수. 전체 마켓을 조회할 때 URL이 너무 길어지지 않게 나눈다.
const TICKER_CHUNK_SIZE = 100;

export async function fetchTickers(
  markets: string[],
  names: Map<string, string>,
  signal?: AbortSignal,
): Promise<CoinTicker[]> {
  const chunks: string[][] = [];
  for (let i = 0; i < markets.length; i += TICKER_CHUNK_SIZE) {
    chunks.push(markets.slice(i, i + TICKER_CHUNK_SIZE));
  }
  const results = await Promise.all(
    chunks.map((chunk) => getJson<RawTicker[]>(`/ticker?markets=${chunk.join(",")}`, signal)),
  );
  return results.flat().map((t) => ({
    market: t.market,
    symbol: t.market.replace("KRW-", ""),
    koreanName: names.get(t.market) ?? t.market.replace("KRW-", ""),
    price: t.trade_price,
    changeRate: t.signed_change_rate,
    changePrice: t.signed_change_price,
    high: t.high_price,
    low: t.low_price,
    tradeAmount24h: t.acc_trade_price_24h,
  }));
}

// 급등 TOP: 전체 원화 마켓 중 전일 대비 상승률이 높은 순.
// 거래가 거의 없는 코인이 몇 건의 체결로 튀는 경우를 거르려고 24시간 거래대금 10억원 이상만 본다.
export const TOP_GAINER_MIN_TRADE_AMOUNT = 10_0000_0000;

export async function fetchTopGainers(
  names: Map<string, string>,
  limit: number,
  signal?: AbortSignal,
): Promise<string[]> {
  const markets = [...names.keys()].filter((m) => m.startsWith("KRW-"));
  const tickers = await fetchTickers(markets, names, signal);
  return tickers
    .filter((t) => t.changeRate > 0 && t.tradeAmount24h >= TOP_GAINER_MIN_TRADE_AMOUNT)
    .sort((a, b) => b.changeRate - a.changeRate)
    .slice(0, limit)
    .map((t) => t.market);
}

// 일봉 캔들. API는 최신순으로 주므로 차트에 쓰기 좋게 과거→현재 순으로 뒤집는다.
export async function fetchDailyCandles(
  market: string,
  count: number,
  signal?: AbortSignal,
): Promise<Candle[]> {
  const data = await getJson<RawCandle[]>(`/candles/days?market=${market}&count=${count}`, signal);
  return data
    .map((c) => ({
      time: c.candle_date_time_kst.slice(0, 10),
      open: c.opening_price,
      high: c.high_price,
      low: c.low_price,
      close: c.trade_price,
      volume: c.candle_acc_trade_price,
    }))
    .reverse();
}

// 단순 이동평균. 기간이 모자란 앞부분은 null로 두어 선을 그리지 않는다.
export function movingAverage(candles: Candle[], period: number): (number | null)[] {
  let sum = 0;
  return candles.map((c, i) => {
    sum += c.close;
    if (i >= period) sum -= candles[i - period].close;
    return i >= period - 1 ? sum / period : null;
  });
}

// 원화 가격 표시. 가격이 낮은 코인은 소수점까지 보여줘야 움직임이 보인다.
export function formatKrwPrice(price: number): string {
  const abs = Math.abs(price);
  if (abs >= 100) return Math.round(price).toLocaleString("ko-KR");
  if (abs >= 1) return price.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
  if (abs >= 0.01) return price.toLocaleString("ko-KR", { maximumFractionDigits: 4 });
  return price.toLocaleString("ko-KR", { maximumSignificantDigits: 4 });
}

export function formatChangeRate(rate: number): string {
  return `${rate > 0 ? "+" : ""}${(rate * 100).toFixed(2)}%`;
}

export function formatSignedPrice(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}${formatKrwPrice(Math.abs(value))}`;
}

// 상승/하락에 따른 색 (국내 거래소 관례: 상승 빨강, 하락 파랑)
export function changeColor(value: number): string {
  if (value > 0) return "text-[#f75467]";
  if (value < 0) return "text-[#4d9fff]";
  return "text-slate-300";
}

export function changeArrow(value: number): string {
  if (value > 0) return "▲";
  if (value < 0) return "▼";
  return "-";
}
