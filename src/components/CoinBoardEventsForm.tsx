"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PinModal from "@/components/PinModal";
import { MAX_BOARD_EVENTS, createEmptyEvent, type BoardEvent } from "@/lib/coin-board";

// 코인 시세판 오른쪽 배너에 순서대로 돌아가며 노출할 빗썸 이벤트를 관리한다.
export default function CoinBoardEventsForm() {
  const [pin, setPin] = useState<string | null>(null);
  const [events, setEvents] = useState<BoardEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/coin-board/events", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { events?: BoardEvent[]; error?: string }) => {
        if (cancelled) return;
        if (data.error) setMessage({ type: "error", text: data.error });
        setEvents(data.events ?? []);
      })
      .catch(() => {
        if (!cancelled) setMessage({ type: "error", text: "이벤트 목록을 불러오지 못했습니다." });
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function updateEvent(id: string, patch: Partial<BoardEvent>) {
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  function moveEvent(index: number, offset: -1 | 1) {
    setEvents((prev) => {
      const target = index + offset;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function handleUpload(id: string, file: File) {
    if (!pin) return;
    setUploadingId(id);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append("pin", pin);
      formData.append("eventId", id);
      formData.append("file", file);
      const res = await fetch("/api/coin-board/upload-image", { method: "POST", body: formData });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? "업로드에 실패했습니다.");
      updateEvent(id, { imageUrl: data.url });
      setMessage({ type: "ok", text: "이미지를 올렸습니다. [저장]을 눌러야 시세판에 반영됩니다." });
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "업로드에 실패했습니다." });
    } finally {
      setUploadingId(null);
    }
  }

  async function handleSave() {
    if (!pin) return;
    if (events.some((e) => !e.title.trim())) {
      setMessage({ type: "error", text: "모든 이벤트에 제목을 입력해주세요." });
      return;
    }
    setIsSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/coin-board/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin, events }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "저장에 실패했습니다.");
      setMessage({ type: "ok", text: "저장했습니다. 시세판에는 5분 안에 반영됩니다." });
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "저장에 실패했습니다." });
    } finally {
      setIsSaving(false);
    }
  }

  // PIN은 화면 진입 시 받아 두고, 실제 검증은 저장·업로드 때 서버가 한다.
  if (!pin) {
    return (
      <PinModal
        onSubmit={(value) => setPin(value)}
        onCancel={() => window.history.back()}
      />
    );
  }

  const inputClass =
    "w-full rounded-lg border border-orange-500/30 bg-[#120b05] px-3 py-2 text-white placeholder:text-slate-500";

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">코인 시세판 · 빗썸 이벤트 관리</h1>
        <Link href="/coin-board" className="text-sm text-orange-400 underline">
          시세판 보기
        </Link>
      </div>
      <p className="text-sm text-slate-400">
        등록한 이벤트는 시세판 오른쪽 배너에 8초마다 순서대로 노출됩니다. 최대 {MAX_BOARD_EVENTS}개까지
        등록할 수 있습니다.
      </p>

      {isLoading ? (
        <p className="text-slate-400">불러오는 중…</p>
      ) : (
        <div className="flex flex-col gap-4">
          {events.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-600 p-6 text-center text-slate-400">
              등록된 이벤트가 없습니다. 이벤트가 없으면 환영 문구가 표시됩니다.
            </p>
          )}

          {events.map((event, index) => (
            <div
              key={event.id}
              className="flex flex-col gap-3 rounded-2xl border border-orange-500/20 bg-[#1f140a]/60 p-5"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-orange-400">이벤트 {index + 1}</span>
                <div className="flex gap-2 text-sm">
                  <button type="button" onClick={() => moveEvent(index, -1)} disabled={index === 0} className="rounded border border-slate-600 px-2 py-1 text-slate-200 disabled:opacity-30">
                    ▲ 위로
                  </button>
                  <button type="button" onClick={() => moveEvent(index, 1)} disabled={index === events.length - 1} className="rounded border border-slate-600 px-2 py-1 text-slate-200 disabled:opacity-30">
                    ▼ 아래로
                  </button>
                  <button type="button" onClick={() => setEvents((prev) => prev.filter((e) => e.id !== event.id))} className="rounded border border-red-500/50 px-2 py-1 text-red-400">
                    삭제
                  </button>
                </div>
              </div>

              <input
                className={inputClass}
                placeholder="제목 (예: 신규 가입 웰컴 이벤트)"
                maxLength={60}
                value={event.title}
                onChange={(e) => updateEvent(event.id, { title: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder="안내 문구 (예: 첫 거래 시 최대 5만원 혜택)"
                maxLength={120}
                value={event.description}
                onChange={(e) => updateEvent(event.id, { description: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder="기간 (예: 12.01 ~ 12.31)"
                maxLength={40}
                value={event.period}
                onChange={(e) => updateEvent(event.id, { period: e.target.value })}
              />

              <div className="flex items-center gap-3">
                {event.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- 업로드된 외부 URL 미리보기라 일반 img를 쓴다
                  <img src={event.imageUrl} alt="" className="h-16 w-28 rounded-lg object-cover" />
                )}
                <label className="cursor-pointer rounded-lg border border-orange-500/40 px-3 py-2 text-sm text-orange-300">
                  {uploadingId === event.id ? "올리는 중…" : event.imageUrl ? "배너 이미지 변경" : "배너 이미지 올리기 (선택)"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingId !== null}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleUpload(event.id, file);
                      e.target.value = "";
                    }}
                  />
                </label>
                {event.imageUrl && (
                  <button type="button" onClick={() => updateEvent(event.id, { imageUrl: null })} className="text-sm text-slate-400 underline">
                    이미지 빼기
                  </button>
                )}
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={() => setEvents((prev) => [...prev, createEmptyEvent()])}
            disabled={events.length >= MAX_BOARD_EVENTS}
            className="rounded-xl border border-dashed border-orange-500/50 py-3 text-orange-300 disabled:opacity-40"
          >
            + 이벤트 추가
          </button>
        </div>
      )}

      {message && (
        <p className={`text-sm font-medium ${message.type === "ok" ? "text-emerald-400" : "text-red-400"}`}>
          {message.text}
        </p>
      )}

      <button
        type="button"
        onClick={handleSave}
        disabled={isSaving || isLoading}
        className="rounded-full bg-orange-500 py-3 text-lg font-semibold text-white shadow-[0_0_15px_rgba(249,115,22,0.4)] disabled:bg-orange-500/50"
      >
        {isSaving ? "저장 중…" : "저장"}
      </button>
    </div>
  );
}
