import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { SETTINGS_PIN } from "@/lib/auth";

// 심볼은 영문 대문자·숫자만 허용해 저장 경로를 안전하게 만든다.
const SYMBOL_PATTERN = /^[A-Z0-9]{1,15}$/;

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const pin = formData.get("pin");
    const symbol = formData.get("symbol");
    const file = formData.get("file");

    if (pin !== SETTINGS_PIN) {
      return NextResponse.json({ error: "비밀번호가 올바르지 않습니다." }, { status: 401 });
    }

    if (typeof symbol !== "string" || !SYMBOL_PATTERN.test(symbol) || !(file instanceof File)) {
      return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
    }

    const supabase = createAdminClient();
    const extension = (file.name.split(".").pop() || "png").replace(/[^a-z0-9]/gi, "");
    const path = `coinboard-icon-${symbol}.${extension}`;

    const { error } = await supabase.storage
      .from("lottery-assets")
      .upload(path, file, { upsert: true, contentType: file.type });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from("lottery-assets").getPublicUrl(path);

    // 아이콘 URL은 관리 화면에서 코인 구성과 함께 저장할 때 반영된다.
    return NextResponse.json({ url: `${publicUrl}?v=${Date.now()}` });
  } catch (err) {
    const message = err instanceof Error ? err.message : "업로드에 실패했습니다.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
