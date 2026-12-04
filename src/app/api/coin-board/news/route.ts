import { NextResponse } from "next/server";
import type { NewsItem } from "@/lib/coin-board";

// 코인 전문 매체의 공개 RSS. 헤드라인(제목·매체·시각)만 보여준다.
// 매체를 바꾸거나 늘리려면 이 목록만 수정하면 된다.
const NEWS_FEEDS = [
  { source: "블록미디어", url: "https://www.blockmedia.co.kr/feed" },
  { source: "토큰포스트", url: "https://www.tokenpost.kr/rss" },
];

const MAX_ITEMS = 20;
// 현황판이 여러 대 켜져 있어도 매체 서버에 부담을 주지 않도록 서버에서 2분간 재사용한다.
const CACHE_TTL_MS = 2 * 60 * 1000;

let cache: { items: NewsItem[]; fetchedAt: number } | null = null;

// RSS 텍스트의 CDATA를 벗기고 HTML 엔티티를 사람이 읽는 문자로 바꾼다.
function cleanText(raw: string): string {
  return raw
    .replace(/^<!\[CDATA\[/, "")
    .replace(/\]\]>$/, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .trim();
}

function pickTag(xml: string, tag: string): string {
  const match = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(xml);
  return match ? cleanText(match[1].trim()) : "";
}

async function fetchFeed(feed: (typeof NEWS_FEEDS)[number]): Promise<NewsItem[]> {
  const res = await fetch(feed.url, {
    headers: { "User-Agent": "Mozilla/5.0 (CoinBoard RSS reader)" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${feed.source} RSS 오류 (${res.status})`);
  const xml = await res.text();

  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/g) ?? [];
  return items
    .map((item) => {
      const date = new Date(pickTag(item, "pubDate"));
      return {
        title: pickTag(item, "title"),
        source: feed.source,
        link: pickTag(item, "link"),
        publishedAt: Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString(),
      };
    })
    .filter((item) => item.title);
}

export async function GET() {
  if (cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
    return NextResponse.json({ items: cache.items });
  }

  // 한 매체가 실패해도 나머지 매체 뉴스는 보여준다.
  const results = await Promise.allSettled(NEWS_FEEDS.map(fetchFeed));
  const items = results
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, MAX_ITEMS);

  if (items.length === 0) {
    // 모두 실패하면 직전 캐시라도 돌려줘서 하단 속보 띠가 비지 않게 한다.
    if (cache) return NextResponse.json({ items: cache.items });
    return NextResponse.json({ items: [], error: "뉴스를 불러오지 못했습니다." }, { status: 502 });
  }

  cache = { items, fetchedAt: Date.now() };
  return NextResponse.json({ items });
}
