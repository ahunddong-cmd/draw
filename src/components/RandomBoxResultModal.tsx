"use client";

import { useEffect } from "react";
import Fireworks from "@/components/Fireworks";

type Props = {
  prizeName: string;
  imageUrl: string | null;
  onClose: () => void;
};

// 랜덤박스는 꽝이 없어 항상 당첨이므로, 등수 개념 없이 굿즈 이름·이미지만 보여준다.
export default function RandomBoxResultModal({ prizeName, imageUrl, onClose }: Props) {
  useEffect(() => {
    // 당첨 굿즈 이미지가 뜨는 순간 "대박이네요" 효과음을 재생한다.
    new Audio("/random-box-win.m4a").play().catch(() => {});
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
      onClick={onClose}
    >
      <div className="pointer-events-none fixed inset-0 z-0">
        <Fireworks rank={1} />
      </div>
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 flex w-72 flex-col items-center gap-4 rounded-2xl bg-white p-5 text-center shadow-2xl animate-[card-flip-in_0.4s_ease-out]"
      >
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage의 외부 URL이라 next/image 최적화 대상이 아니다
          <img
            src={imageUrl}
            alt={prizeName}
            className="h-40 w-full rounded-xl object-contain"
          />
        ) : (
          <div className="flex h-40 w-full items-center justify-center rounded-xl bg-orange-50 text-5xl">
            🎁
          </div>
        )}
        <span className="text-sm font-bold text-orange-500">당첨을 축하합니다!</span>
        <span className="text-xl font-bold text-black">{prizeName}</span>
        <button
          type="button"
          onClick={onClose}
          className="mt-1 w-full rounded-full bg-orange-500 py-2 font-semibold text-white"
        >
          확인
        </button>
      </div>
    </div>
  );
}
