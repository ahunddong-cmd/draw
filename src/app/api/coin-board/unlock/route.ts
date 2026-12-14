import { NextResponse } from "next/server";
import {
  COIN_BOARD_ACCESS_COOKIE,
  COIN_BOARD_ACCESS_MAX_AGE,
  coinBoardAccessToken,
  rejectIfNotAdmin,
} from "@/lib/auth";

// 현황판 화면 잠금 해제: 비밀번호가 맞으면 이 기기에 접근 쿠키를 남긴다.
export async function POST(request: Request) {
  let pin: unknown;
  try {
    ({ pin } = (await request.json()) as { pin?: unknown });
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }

  const denied = await rejectIfNotAdmin(pin);
  if (denied) return denied;

  const token = coinBoardAccessToken();
  if (!token) {
    return NextResponse.json({ error: "서버 설정을 확인해 주세요." }, { status: 500 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(COIN_BOARD_ACCESS_COOKIE, token, {
    httpOnly: true, // 화면의 스크립트에서 읽을 수 없게
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: COIN_BOARD_ACCESS_MAX_AGE,
  });
  return res;
}
