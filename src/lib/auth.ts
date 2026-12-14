// 서버 전용: 관리자 비밀번호 확인.
// 비밀번호는 코드(공개 GitHub 저장소)나 브라우저로 내려가는 JS에 넣지 않고,
// 서버 환경변수 ADMIN_PASSWORD 에만 둔다. 이 파일은 API 라우트에서만 import 한다.
import { createHash, timingSafeEqual } from "node:crypto";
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
