"use client";

import { useState } from "react";
import { verifyAdminPin } from "@/lib/admin-client";
import type { RandomBoxCell, RandomBoxPrize } from "@/lib/random-box";
import GiftBoxRevealModal from "@/components/GiftBoxRevealModal";
import RandomBoxResultModal from "@/components/RandomBoxResultModal";
import PinModal from "@/components/PinModal";

type Props = {
  board: RandomBoxCell[];
  prizes: RandomBoxPrize[];
  onReveal: (id: number) => void;
  onReset: () => void;
};

export default function RandomBoxPlay({ board, prizes, onReveal, onReset }: Props) {
  const [pendingCell, setPendingCell] = useState<RandomBoxCell | null>(null);
  const [activeCell, setActiveCell] = useState<RandomBoxCell | null>(null);
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [isCheckingPin, setIsCheckingPin] = useState(false);

  const remaining = board.filter((cell) => !cell.revealed).length;
  const finished = remaining === 0;

  // 비밀번호는 브라우저에 두지 않고 서버에 맞는지 물어본다.
  async function handlePinSubmit(pin: string) {
    setIsCheckingPin(true);
    const error = await verifyAdminPin(pin);
    setIsCheckingPin(false);
    if (error) {
      setPinError(error);
      return;
    }
    setShowPinModal(false);
    setPinError(null);
    onReset();
  }

  function handleBoxClick(cell: RandomBoxCell) {
    setPendingCell(cell); // 바로 결과를 보여주지 않고, 상자를 열지 먼저 확인한다.
  }

  function handleGiftBoxConfirm() {
    if (!pendingCell) return;
    onReveal(pendingCell.id);
    setActiveCell(pendingCell); // 상자를 연 뒤 굿즈를 화면 중앙 팝업으로 보여준다.
    setPendingCell(null);
  }

  const activePrize = activeCell ? prizes.find((prize) => prize.id === activeCell.prizeId) : null;

  return (
    <div className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">랜덤박스</h1>
          <p className="text-sm text-slate-400">
            남은 박스 {remaining} / 전체 {board.length}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowPinModal(true)}
          className="rounded-full border border-slate-600 px-4 py-2 text-sm font-medium text-slate-200 hover:border-orange-400 hover:text-orange-300"
        >
          처음부터 다시
        </button>
      </div>

      {finished && (
        <div className="mt-6 rounded-xl border border-orange-400/40 bg-orange-500/10 p-4 text-center font-semibold text-orange-200">
          모든 박스를 열었습니다
        </div>
      )}

      {/* 모바일에서 2열부터 시작해 화면이 넓어질수록 3~4열로 늘어나는, 터치하기 좋은 큼직한 박스 그리드 */}
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {board.map((cell) => (
          <button
            key={cell.id}
            type="button"
            onClick={() => handleBoxClick(cell)}
            disabled={cell.revealed}
            aria-label={cell.revealed ? `${cell.id + 1}번, 개봉 완료` : `${cell.id + 1}번 박스, 열지 않음`}
            className={
              "relative flex flex-col items-center justify-center gap-2 rounded-2xl border p-4 transition-all " +
              (!cell.revealed
                ? "border-orange-300/50 bg-orange-500/10 shadow-[0_0_10px_rgba(249,115,22,0.2)] active:scale-95 active:bg-orange-500/20"
                : "border-slate-700 bg-[#1f140a]")
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- 고정된 정적 UI 이미지라 next/image 없이 표시한다 */}
            <img
              src="/gift-box-closed.png"
              alt=""
              aria-hidden="true"
              className={"h-16 w-16 object-contain sm:h-20 sm:w-20 " + (cell.revealed ? "opacity-30" : "")}
            />
            <span className={"text-sm font-bold " + (cell.revealed ? "text-slate-500" : "text-white")}>
              {cell.id + 1}번
            </span>
            {cell.revealed && (
              <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/40 text-xs font-semibold text-slate-200">
                개봉 완료
              </span>
            )}
          </button>
        ))}
      </div>

      {pendingCell && (
        <GiftBoxRevealModal
          number={pendingCell.id + 1}
          onConfirm={handleGiftBoxConfirm}
          onCancel={() => setPendingCell(null)}
          openSoundUrl="/random-box-open.m4a"
        />
      )}

      {activeCell && activePrize && (
        <RandomBoxResultModal
          prizeName={activePrize.name}
          imageUrl={activePrize.imageUrl}
          onClose={() => setActiveCell(null)}
        />
      )}

      {showPinModal && (
        <PinModal
          onSubmit={handlePinSubmit}
          isSubmitting={isCheckingPin}
          onCancel={() => {
            setShowPinModal(false);
            setPinError(null);
          }}
          error={pinError}
        />
      )}
    </div>
  );
}
