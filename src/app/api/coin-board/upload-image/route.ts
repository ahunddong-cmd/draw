import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { SETTINGS_PIN } from "@/lib/auth";

// 이벤트 id는 영문 소문자·숫자·하이픈만 허용해 저장 경로를 안전하게 만든다.
const EVENT_ID_PATTERN = /^[a-z0-9-]{1,40}$/;

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const pin = formData.get("pin");
    const eventId = formData.get("eventId");
    const file = formData.get("file");

    if (pin !== SETTINGS_PIN) {
      return NextResponse.json({ error: "비밀번호가 올바르지 않습니다." }, { status: 401 });
    }

    if (typeof eventId !== "string" || !EVENT_ID_PATTERN.test(eventId) || !(file instanceof File)) {
      return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
    }

    const supabase = createAdminClient();
    const extension = (file.name.split(".").pop() || "png").replace(/[^a-z0-9]/gi, "");
    const path = `coinboard-event-${eventId}.${extension}`;

    const { error } = await supabase.storage
      .from("lottery-assets")
      .upload(path, file, { upsert: true, contentType: file.type });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from("lottery-assets").getPublicUrl(path);

    // 이미지 URL은 클라이언트가 이벤트 목록과 함께 저장할 때 반영된다.
    return NextResponse.json({ url: `${publicUrl}?v=${Date.now()}` });
  } catch (err) {
    const message = err instanceof Error ? err.message : "업로드에 실패했습니다.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
