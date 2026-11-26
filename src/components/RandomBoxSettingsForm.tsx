"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  MAX_BOXES,
  MAX_PRIZES,
  MIN_BOXES,
  generateLocalId,
  isRandomBoxSettingsValid,
  totalPrizeQuantity,
  type RandomBoxPrize,
  type RandomBoxSettings,
} from "@/lib/random-box";
import PinModal from "@/components/PinModal";

const DEFAULT_BOX_COUNT = 10;

type Props = {
  onStart: (settings: RandomBoxSettings) => void;
};

// PIN 확인이 필요한 동작: 굿즈 이미지 업로드, 랜덤박스 시작(설정 저장)
type PendingAction = { type: "prize"; id: string; file: File } | { type: "start" } | null;

export default function RandomBoxSettingsForm({ onStart }: Props) {
  const [eventTitle, setEventTitle] = useState("");
  const [boxCount, setBoxCount] = useState(DEFAULT_BOX_COUNT);
  const [prizes, setPrizes] = useState<RandomBoxPrize[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 마운트 시 Supabase에 저장된 공유 설정을 불러온다. 어느 기기에서 열어도 같은 값이 보여야 한다.
  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch("/api/random-box/settings");
        const data = await res.json();
        if (cancelled) return;

        if (data.settings) {
          setEventTitle(data.settings.eventTitle ?? "");
          setBoxCount(data.settings.boxCount ?? DEFAULT_BOX_COUNT);
          setPrizes(data.settings.prizes ?? []);
        }
      } catch {
        if (!cancelled) {
          setLoadError("저장된 설정을 불러오지 못했습니다. 기본값으로 시작합니다.");
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const settings: RandomBoxSettings = { eventTitle, boxCount, prizes };
  const assignedCount = totalPrizeQuantity(prizes);
  const valid = isRandomBoxSettingsValid(settings);

  function addPrize() {
    if (prizes.length >= MAX_PRIZES) return;
    setPrizes((prev) => [
      ...prev,
      { id: generateLocalId(), name: "", quantity: 1, imageUrl: null },
    ]);
  }

  function removePrize(id: string) {
    setPrizes((prev) => prev.filter((prize) => prize.id !== id));
  }

  function updatePrize<K extends keyof RandomBoxPrize>(
    id: string,
    key: K,
    value: RandomBoxPrize[K],
  ) {
    setPrizes((prev) => prev.map((prize) => (prize.id === id ? { ...prize, [key]: value } : prize)));
  }

  function handlePrizeFileSelected(id: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setActionError(null);
    setPendingAction({ type: "prize", id, file });
  }

  function handleStartClick() {
    if (!valid) return;
    setActionError(null);
    setPendingAction({ type: "start" });
  }

  // PIN 입력 후 실제 업로드/저장을 수행한다.
  async function handlePinSubmit(pin: string) {
    if (!pendingAction) return;
    setIsSubmitting(true);
    setActionError(null);

    try {
      if (pendingAction.type === "start") {
        const res = await fetch("/api/random-box/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin, settings }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "저장에 실패했습니다.");
        setPendingAction(null);
        onStart(settings);
        return;
      }

      const body = new FormData();
      body.append("pin", pin);
      body.append("type", `prize-${pendingAction.id}`);
      body.append("file", pendingAction.file);
      const res = await fetch("/api/random-box/upload-image", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "업로드에 실패했습니다.");

      updatePrize(pendingAction.id, "imageUrl", data.url);
      setPendingAction(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "요청 중 문제가 발생했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center px-6 py-10">
        <p className="text-slate-400">설정을 불러오는 중...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-10">
      <div>
        <Link
          href="/games"
          className="mb-4 inline-block self-start rounded-full border border-slate-600 px-4 py-2 text-sm font-medium text-slate-200"
        >
          🏠 홈
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-white">랜덤박스 설정</h1>
        <p className="mt-1 text-sm text-slate-400">
          굿즈를 등록하고 박스 개수만큼 수량을 나눠 담은 뒤 랜덤박스를 시작하세요.
        </p>
        {loadError && <p className="mt-1 text-sm text-red-400">{loadError}</p>}
      </div>

      <section className="flex flex-col gap-3 rounded-2xl border border-orange-500/20 bg-[#1f140a]/60 p-5">
        <label className="text-lg font-semibold text-white">행사 문구 (선택)</label>
        <p className="text-sm text-slate-400">
          로고 옆에 노출할 문구입니다. 비워두면 로고만 표시됩니다.
        </p>
        <input
          type="text"
          value={eventTitle}
          onChange={(e) => setEventTitle(e.target.value)}
          placeholder="예: OO사 미팅"
          className="w-full rounded-lg border border-orange-500/30 bg-[#120b05] px-3 py-2 text-white placeholder:text-slate-600"
        />
        {eventTitle && (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl bg-white px-4 py-3">
            <span className="text-sm font-bold text-zinc-500">빗썸 로고</span>
            <span className="text-[32.5px] font-bold text-orange-500">{eventTitle}</span>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-orange-500/20 bg-[#1f140a]/60 p-5">
        <label className="text-lg font-semibold text-white">
          박스 개수 <span className="text-orange-300">({boxCount}개)</span>
        </label>
        <input
          type="range"
          min={MIN_BOXES}
          max={MAX_BOXES}
          value={boxCount}
          onChange={(e) => setBoxCount(Number(e.target.value))}
          className="h-3 w-full accent-orange-400"
        />
        <div className="flex items-center gap-3">
          <input
            type="number"
            min={MIN_BOXES}
            max={MAX_BOXES}
            value={boxCount}
            onChange={(e) => setBoxCount(Number(e.target.value))}
            className="w-28 rounded-lg border border-orange-500/30 bg-[#120b05] px-3 py-2 text-lg text-white"
          />
          <span className="text-sm text-slate-400">
            {MIN_BOXES}개 ~ {MAX_BOXES}개
          </span>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <label className="text-lg font-semibold text-white">굿즈 목록</label>
          <button
            type="button"
            onClick={addPrize}
            disabled={prizes.length >= MAX_PRIZES}
            className="rounded-full border border-orange-400 px-3 py-1.5 text-sm font-medium text-orange-300 disabled:cursor-not-allowed disabled:border-slate-700 disabled:text-slate-600"
          >
            + 굿즈 추가
          </button>
        </div>
        <p className="text-sm text-slate-400">
          랜덤박스는 꽝이 없어서, 굿즈 수량의 합이 박스 개수와 정확히 같아야 합니다.
        </p>

        <div className="flex flex-col gap-2">
          {prizes.map((prize, index) => (
            <div
              key={prize.id}
              className="flex flex-col gap-2 rounded-xl border border-orange-500/20 bg-[#1f140a]/60 p-3"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="w-14 shrink-0 font-semibold text-white">굿즈 {index + 1}</span>
                <input
                  type="text"
                  value={prize.name}
                  onChange={(e) => updatePrize(prize.id, "name", e.target.value)}
                  placeholder="예: 빗썸 텀블러"
                  aria-label={`굿즈 ${index + 1} 이름`}
                  className="min-w-0 flex-1 rounded-lg border border-orange-500/20 bg-[#120b05] px-3 py-1.5 text-sm text-white placeholder:text-slate-600"
                />
                <input
                  type="number"
                  min={1}
                  value={prize.quantity}
                  onChange={(e) => updatePrize(prize.id, "quantity", Number(e.target.value))}
                  aria-label={`굿즈 ${index + 1} 수량`}
                  className="w-16 rounded-lg border border-orange-500/30 bg-[#120b05] px-2 py-1.5 text-right text-white"
                />
                <span className="text-sm text-slate-400">개</span>
                <button
                  type="button"
                  onClick={() => removePrize(prize.id)}
                  className="ml-auto rounded-lg px-2 py-1 text-slate-500 hover:text-red-400"
                  aria-label={`굿즈 ${index + 1} 삭제`}
                >
                  ✕
                </button>
              </div>
              <div className="flex items-center gap-3">
                {prize.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage의 외부 URL이라 next/image 최적화 대상이 아니다
                  <img
                    src={prize.imageUrl}
                    alt={`${prize.name || "굿즈"} 이미지`}
                    className="h-12 w-12 rounded-lg border border-orange-500/30 bg-white object-contain p-0.5"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-600 text-[10px] text-slate-500">
                    없음
                  </div>
                )}
                <label className="cursor-pointer rounded-full border border-orange-400/60 px-3 py-1 text-xs font-medium text-orange-300">
                  {prize.imageUrl ? "이미지 변경" : "이미지 업로드 (선택)"}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePrizeFileSelected(prize.id, e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          ))}
          {prizes.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-700 p-4 text-center text-sm text-slate-500">
              아직 등록된 굿즈가 없습니다. &ldquo;+ 굿즈 추가&rdquo;로 시작하세요.
            </p>
          )}
        </div>

        <p
          className={
            assignedCount !== boxCount
              ? "text-sm font-medium text-red-400"
              : "text-sm text-slate-400"
          }
        >
          굿즈 수량 합계 {assignedCount}개 / 박스 {boxCount}개
          {assignedCount !== boxCount && " — 두 숫자가 정확히 같아야 합니다"}
        </p>
      </section>

      <button
        type="button"
        onClick={handleStartClick}
        disabled={!valid}
        className="mt-4 rounded-full border border-orange-300/50 bg-orange-500 py-4 text-lg font-bold text-white shadow-[0_0_25px_rgba(249,115,22,0.45)] transition-shadow active:shadow-[0_0_10px_rgba(249,115,22,0.3)] disabled:cursor-not-allowed disabled:border-transparent disabled:bg-slate-700 disabled:text-slate-400 disabled:shadow-none"
      >
        랜덤박스 시작하기
      </button>

      {pendingAction && (
        <PinModal
          onSubmit={handlePinSubmit}
          onCancel={() => {
            setPendingAction(null);
            setActionError(null);
          }}
          error={actionError}
          isSubmitting={isSubmitting}
        />
      )}
    </div>
  );
}
