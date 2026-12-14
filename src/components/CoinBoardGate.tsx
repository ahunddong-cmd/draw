"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import PinModal from "@/components/PinModal";

// 현황판 잠금 화면: 비밀번호가 맞으면 서버가 접근 쿠키를 남기고, 화면을 다시 그려 현황판을 연다.
export default function CoinBoardGate() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  async function handleSubmit(pin: string) {
    if (isChecking) return;
    setIsChecking(true);
    setError(null);
    try {
      const res = await fetch("/api/coin-board/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      if (res.ok) {
        router.refresh();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "비밀번호를 확인하지 못했습니다.");
    } catch {
      setError("서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsChecking(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#0b0704]">
      <PinModal
        title="코인시세 현황판"
        description="현황판 비밀번호를 입력하세요."
        onSubmit={handleSubmit}
        error={error}
        isSubmitting={isChecking}
      />
    </main>
  );
}
