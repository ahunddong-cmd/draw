import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { SETTINGS_PIN } from "@/lib/auth";
import { DEFAULT_BOARD_CONFIG, normalizeBoardConfig } from "@/lib/coin-board";

// 시세판 코인 구성은 DB 테이블을 새로 만들지 않고, 기존 lottery-assets 버킷에 JSON 파일로 보관한다.
const BUCKET = "lottery-assets";
const CONFIG_PATH = "coinboard-config.json";

export async function GET() {
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.storage.from(BUCKET).download(CONFIG_PATH);

    // 아직 한 번도 저장하지 않았으면 파일이 없으므로 기본 구성으로 응답한다.
    if (error || !data) {
      return NextResponse.json({ config: DEFAULT_BOARD_CONFIG });
    }

    return NextResponse.json({ config: normalizeBoardConfig(JSON.parse(await data.text())) });
  } catch {
    // 설정을 못 읽어도 시세판은 기본 구성으로 계속 돌아가야 한다.
    return NextResponse.json({ config: DEFAULT_BOARD_CONFIG });
  }
}

export async function POST(request: Request) {
  try {
    const { pin, config } = (await request.json()) as { pin: string; config: unknown };

    if (pin !== SETTINGS_PIN) {
      return NextResponse.json({ error: "비밀번호가 올바르지 않습니다." }, { status: 401 });
    }

    // 형식이 틀린 값은 기본값으로 바뀌므로, 요청과 정리 결과가 다르면 잘못된 요청으로 본다.
    const cleaned = normalizeBoardConfig(config);
    const requested = config as Partial<typeof cleaned>;
    if (
      requested?.mainCoin !== cleaned.mainCoin ||
      JSON.stringify(requested?.chartCoins) !== JSON.stringify(cleaned.chartCoins) ||
      JSON.stringify(requested?.listCoins) !== JSON.stringify(cleaned.listCoins)
    ) {
      return NextResponse.json({ error: "코인 구성이 올바르지 않습니다." }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(CONFIG_PATH, JSON.stringify(cleaned), {
        upsert: true,
        contentType: "application/json",
      });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, config: cleaned });
  } catch (err) {
    const message = err instanceof Error ? err.message : "저장에 실패했습니다.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
