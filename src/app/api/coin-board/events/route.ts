import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { SETTINGS_PIN } from "@/lib/auth";
import { MAX_BOARD_EVENTS, type BoardEvent } from "@/lib/coin-board";

// 이벤트 목록은 DB 테이블을 새로 만들지 않고, 기존 lottery-assets 버킷에 JSON 파일로 보관한다.
const BUCKET = "lottery-assets";
const EVENTS_PATH = "coinboard-events.json";

export async function GET() {
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.storage.from(BUCKET).download(EVENTS_PATH);

    // 아직 한 번도 저장하지 않았으면 파일이 없으므로 빈 목록으로 응답한다.
    if (error || !data) {
      return NextResponse.json({ events: [] });
    }

    const parsed = JSON.parse(await data.text()) as { events?: BoardEvent[] };
    return NextResponse.json({ events: Array.isArray(parsed.events) ? parsed.events : [] });
  } catch (err) {
    const message = err instanceof Error ? err.message : "이벤트를 불러오지 못했습니다.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { pin, events } = (await request.json()) as { pin: string; events: BoardEvent[] };

    if (pin !== SETTINGS_PIN) {
      return NextResponse.json({ error: "비밀번호가 올바르지 않습니다." }, { status: 401 });
    }

    if (!Array.isArray(events) || events.length > MAX_BOARD_EVENTS) {
      return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
    }

    // 클라이언트 값을 그대로 믿지 않고 필요한 필드만 문자열로 정리해 저장한다.
    const cleaned: BoardEvent[] = events.map((e) => ({
      id: String(e.id),
      title: String(e.title ?? "").slice(0, 60),
      description: String(e.description ?? "").slice(0, 120),
      period: String(e.period ?? "").slice(0, 40),
      imageUrl: typeof e.imageUrl === "string" && e.imageUrl ? e.imageUrl : null,
    }));

    const supabase = createAdminClient();
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(EVENTS_PATH, JSON.stringify({ events: cleaned }), {
        upsert: true,
        contentType: "application/json",
      });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "저장에 실패했습니다.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
