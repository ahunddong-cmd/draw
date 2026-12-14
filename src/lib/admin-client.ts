// 브라우저용: 관리자 비밀번호를 서버(/api/admin/verify)에 물어본다.
// 맞으면 null, 틀리거나 확인하지 못하면 화면에 보여줄 에러 문구를 돌려준다.
export async function verifyAdminPin(pin: string): Promise<string | null> {
  try {
    const res = await fetch("/api/admin/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
    });
    if (res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return data.error ?? "비밀번호를 확인하지 못했습니다.";
  } catch {
    return "서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  }
}
