"use client";

import { useEffect, useState } from "react";
import { rankLabel, type BoardCell, type Tier } from "@/lib/lottery";
import { verifyAdminPin } from "@/lib/admin-client";
import { playFireworkSound, preloadCelebrationSounds } from "@/lib/sound";
import ResultModal from "@/components/ResultModal";
import PinModal from "@/components/PinModal";
import BoardDetailModal from "@/components/BoardDetailModal";
import GiftBoxRevealModal from "@/components/GiftBoxRevealModal";
import PrizeTable from "@/components/PrizeTable";
import PrizeGoodsImage from "@/components/PrizeGoodsImage";
import QrCodePanel from "@/components/QrCodePanel";

type Props = {
  board: BoardCell[];
  tiers: Tier[];
  qrCodeUrl: string | null;
  prizeImageUrl: string | null;
  boardBackgroundUrl: string | null;
  guideText: string;
  onReveal: (id: number) => void;
  onReset: () => void;
};

export default function LotteryBoard({
  board,
  tiers,
  qrCodeUrl,
  prizeImageUrl,
  boardBackgroundUrl,
  guideText,
  onReveal,
  onReset,
}: Props) {
  const [activeCell, setActiveCell] = useState<BoardCell | null>(null);
  const [pendingCell, setPendingCell] = useState<BoardCell | null>(null);
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [isCheckingPin, setIsCheckingPin] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const remaining = board.filter((cell) => !cell.revealed).length;
  const finished = remaining === 0;

  useEffect(() => {
    // 당첨 순간 지연 없이 재생되도록 등수별 사운드를 뽑기판 진입 시 미리 불러와둔다.
    preloadCelebrationSounds();
  }, []);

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

  function handleCellClick(cell: BoardCell) {
    setPendingCell(cell); // 바로 결과를 보여주지 않고, 선물상자를 열지 먼저 확인한다.
  }

  function handleGiftBoxConfirm() {
    if (!pendingCell) return;
    onReveal(pendingCell.id);
    setActiveCell(pendingCell); // 상자를 연 뒤 결과를 화면 중앙 팝업으로 보여준다.
    if (pendingCell.rank !== null) {
      playFireworkSound(pendingCell.rank); // 클릭(사용자 제스처) 안에서 재생해야 브라우저 자동재생 정책에 걸리지 않는다.
    }
    setPendingCell(null);
  }

  return (
    <div className="relative mx-auto w-full max-w-4xl flex-1 px-6 py-8">
      {/* eslint-disable-next-line @next/next/no-img-element -- 업로드된 배경은 외부 URL일 수 있어 next/image 대신 일반 img를 쓴다 */}
      <img
        src={boardBackgroundUrl || "/board-background.png"}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-0 h-auto w-full opacity-50"
      />

      <div className="relative z-10 flex flex-col gap-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-white">디지털 종이뽑기</h1>
            <div className="flex items-center gap-2">
              <p className="text-sm text-slate-400">
                남은 뽑기 {remaining} / 전체 {board.length}
              </p>
              <button
                type="button"
                onClick={() => setShowDetail(true)}
                className="rounded-full border border-slate-600 px-2 py-0.5 text-xs font-medium text-slate-300 hover:border-orange-400 hover:text-orange-300"
              >
                상세보기
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowPinModal(true)}
            className="rounded-full border border-slate-600 px-4 py-2 text-sm font-medium text-slate-200 hover:border-orange-400 hover:text-orange-300"
          >
            처음부터 다시
          </button>
        </div>

        {guideText && (
          <p className="rounded-xl border border-orange-500/20 bg-[#1f140a]/60 p-3 text-center text-[18px] text-slate-200">
            {guideText}
          </p>
        )}

        <div
          className={
            qrCodeUrl
              ? "flex flex-col items-stretch gap-4 sm:grid sm:grid-cols-[0.8fr_2.1fr] sm:items-stretch"
              : ""
          }
        >
          {qrCodeUrl && <QrCodePanel src={qrCodeUrl} />}
          {/* 등수 목록과 굿즈 이미지는 화면 크기와 상관없이 항상 같은 줄에 놓고 세로
              높이를 맞춘다(items-stretch로 서로의 높이를 따라가게 한다). */}
          <div className="grid grid-cols-2 items-stretch gap-4">
            <div className="w-full min-w-0">
              <PrizeTable tiers={tiers} />
            </div>
            <PrizeGoodsImage src={prizeImageUrl} />
          </div>
        </div>

        {finished && (
          <div className="rounded-xl border border-orange-400/40 bg-orange-500/10 p-4 text-center font-semibold text-orange-200">
            모든 뽑기가 완료되었습니다
          </div>
        )}

        <div className="grid grid-cols-[repeat(auto-fill,minmax(56px,1fr))] gap-2">
          {board.map((cell) => (
            <button
              key={cell.id}
              type="button"
              onClick={() => handleCellClick(cell)}
              disabled={cell.revealed}
              aria-label={
                cell.revealed
                  ? cell.rank
                    ? `${cell.id + 1}번, ${rankLabel(cell.rank)} 당첨`
                    : `${cell.id + 1}번, 꽝`
                  : `${cell.id + 1}번, 뽑지 않음`
              }
              className={
                "relative flex aspect-square items-center justify-center overflow-hidden rounded-lg text-sm font-bold transition-all " +
                (!cell.revealed
                  ? "border border-orange-300/50 bg-orange-500 text-white shadow-[0_0_10px_rgba(249,115,22,0.35)] active:border-orange-200 active:shadow-[0_0_18px_rgba(249,115,22,0.6)]"
                  : cell.rank
                    ? "border border-orange-500/30 bg-[#1f140a] text-white"
                    : "border border-slate-700 bg-[#1f140a] text-slate-500")
              }
            >
              {!cell.revealed ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element -- 아주 작은 칸 안에 들어가는 장식용 아이콘이라 next/image 없이 표시한다 */}
                  <img
                    src="/cell-run-icon.png"
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 h-full w-full scale-150 object-contain p-1.5 opacity-70"
                  />
                  <span className="relative drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]">
                    {cell.id + 1}
                  </span>
                </>
              ) : cell.rank ? (
                rankLabel(cell.rank)
              ) : (
                "꽝"
              )}
            </button>
          ))}
        </div>

        {pendingCell && (
          <GiftBoxRevealModal
            number={pendingCell.id + 1}
            onConfirm={handleGiftBoxConfirm}
            onCancel={() => setPendingCell(null)}
          />
        )}

        {activeCell && (
          <ResultModal
            rank={activeCell.rank}
            prize={tiers.find((tier) => tier.rank === activeCell.rank)?.prize}
            imageUrl={tiers.find((tier) => tier.rank === activeCell.rank)?.resultImageUrl}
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

        {showDetail && (
          <BoardDetailModal board={board} tiers={tiers} onClose={() => setShowDetail(false)} />
        )}
      </div>
    </div>
  );
}
