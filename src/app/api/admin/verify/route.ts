import { NextResponse } from "next/server";
import { rejectIfNotAdmin } from "@/lib/auth";

// 관리자 화면에 들어가기 전 비밀번호만 확인한다 (브라우저에는 비밀번호를 두지 않는다).
export async function POST(request: Request) {
  try {
    const { pin } = (await request.json()) as { pin?: unknown };
    const denied = await rejectIfNotAdmin(pin);
    if (denied) return denied;
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }
}
