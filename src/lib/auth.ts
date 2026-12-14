// 서버 전용: 관리자 비밀번호 확인.
// 비밀번호는 코드(공개 GitHub 저장소)나 브라우저로 내려가는 JS에 넣지 않고,
// 서버 환경변수 ADMIN_PASSWORD 에만 둔다. 이 파일은 API 라우트에서만 import 한다.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

// 틀렸을 때 바로 응답하지 않고 잠깐 기다려, 비밀번호를 연달아 대입해 보는 시도를 느리게 만든다.
const WRONG_PASSWORD_DELAY_MS = 600;

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

// 비밀번호가 맞으면 null, 아니면 그대로 돌려줄 에러 응답을 준다.
export async function rejectIfNotAdmin(pin: unknown): Promise<NextResponse | null> {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) {
    // 환경변수를 빠뜨린 채 배포하면 아무 비밀번호로도 들어갈 수 없게 막고, 원인을 알려 준다.
    return NextResponse.json(
      { error: "서버에 관리자 비밀번호(ADMIN_PASSWORD)가 설정되지 않았습니다." },
      { status: 500 },
    );
  }

  // 길이가 달라도 같은 시간에 비교되도록 해시끼리 비교한다.
  const ok = typeof pin === "string" && timingSafeEqual(sha256(pin), sha256(expected));
  if (ok) return null;

  await new Promise((resolve) => setTimeout(resolve, WRONG_PASSWORD_DELAY_MS));
  return NextResponse.json({ error: "비밀번호가 올바르지 않습니다." }, { status: 401 });
}

// ── 코인시세 현황판 화면 접근 ─────────────────────────────────────────
// 현황판 화면도 비밀번호를 한 번 입력해야 열린다. 디스플레이 PC는 매일 04:00에
// 자동 새로고침되므로, 입력에 성공한 기기에는 쿠키를 남겨 다시 묻지 않는다.
export const COIN_BOARD_ACCESS_COOKIE = "coinboard_access";
// 쿠키 유지 기간: 1년 (비밀번호를 바꾸면 기존 쿠키는 자동으로 무효가 된다)
export const COIN_BOARD_ACCESS_MAX_AGE = 60 * 60 * 24 * 365;

// 쿠키에 넣을 값: 비밀번호 자체가 아니라 비밀번호로 서명한 고정 문자열이다.
// 비밀번호가 바뀌면 값도 바뀌므로 예전 기기는 다시 비밀번호를 입력해야 한다.
export function coinBoardAccessToken(): string | null {
  const secret = process.env.ADMIN_PASSWORD;
  if (!secret) return null;
  return createHmac("sha256", secret).update("coin-board-view").digest("hex");
}

// 쿠키 값이 올바른 접근 토큰인지 확인한다.
export function hasCoinBoardAccess(cookieValue: string | undefined): boolean {
  const expected = coinBoardAccessToken();
  if (!expected || !cookieValue) return false;
  return timingSafeEqual(sha256(cookieValue), sha256(expected));
}
