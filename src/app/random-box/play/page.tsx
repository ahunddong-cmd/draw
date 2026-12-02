"use client";

import { useEffect, useState } from "react";
import RandomBoxPlay from "@/components/RandomBoxPlay";
import EventHeader from "@/components/EventHeader";
import {
  generateBoxes,
  isRandomBoxSettingsValid,
  type RandomBoxCell,
  type RandomBoxSettings,
} from "@/lib/random-box";

// /random-box(운영자 설정 화면)와는 별도로, 미팅 상대방 등 사용자에게 바로 전달할 수 있는
// 직행 플레이 URL. 설정 화면을 거치지 않고 서버에 저장된 최신 설정으로 바로 박스를 생성한다.
const SESSION_STORAGE_KEY = "random-box:direct-play-session";

type Session = {
  settings: RandomBoxSettings;
  board: RandomBoxCell[];
};

export default function RandomBoxDirectPlayPage() {
  const [settings, setSettings] = useState<RandomBoxSettings | null>(null);
  const [board, setBoard] = useState<RandomBoxCell[] | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 마운트 시 1회: 이 기기에 진행 중이던 판이 있으면 복원하고, 없으면 서버 설정으로 새로 생성한다.
  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const raw = localStorage.getItem(SESSION_STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as Session;
          if (saved.settings && saved.board) {
            setSettings(saved.settings);
            setBoard(saved.board);
            setIsReady(true);
            return;
          }
        }
      } catch {
        // 저장된 값이 손상되었으면 무시하고 서버에서 새로 받아온다.
      }

      try {
        const res = await fetch("/api/random-box/settings");
        const data = await res.json();
        if (cancelled) return;

        if (!data.settings || !isRandomBoxSettingsValid(data.settings)) {
          setError("아직 등록된 랜덤박스 설정이 없습니다. 운영자에게 설정을 먼저 요청해주세요.");
          return;
        }

        setSettings(data.settings);
        setBoard(generateBoxes(data.settings));
      } catch {
        if (!cancelled) {
          setError("설정을 불러오지 못했습니다. 네트워크 상태를 확인하고 새로고침해주세요.");
        }
      } finally {
        if (!cancelled) setIsReady(true);
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, []);

  // 진행 중인 판이 바뀔 때마다(박스 개봉 등) 이 기기에 저장해, 새로고침해도 이어서 보인다.
  useEffect(() => {
    if (!isReady || !settings || !board) return;
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ settings, board }));
  }, [settings, board, isReady]);

  function handleReveal(id: number) {
    setBoard((prev) =>
      prev
        ? prev.map((cell) => (cell.id === id ? { ...cell, revealed: true } : cell))
        : prev,
    );
  }

  // 이 화면에는 별도 설정 화면이 없으므로, "처음부터 다시"를 누르면 서버의 최신 설정을
  // 다시 받아와 새 박스판을 섞어서 바로 다음 참가자를 이어서 받을 수 있게 한다.
  async function handleReset() {
    try {
      const res = await fetch("/api/random-box/settings");
      const data = await res.json();
      if (data.settings && isRandomBoxSettingsValid(data.settings)) {
        setSettings(data.settings);
        setBoard(generateBoxes(data.settings));
        return;
      }
    } catch {
      // 네트워크 문제 시에는 기존에 가지고 있던 설정으로 판만 새로 섞는다.
    }
    if (settings) {
      setBoard(generateBoxes(settings));
    }
  }

  if (!isReady) {
    return <div className="flex flex-1 flex-col" />;
  }

  if (error || !settings || !board) {
    return (
      <div className="flex flex-1 flex-col">
        <EventHeader eventTitle={settings?.eventTitle} />
        <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="text-slate-300">{error ?? "설정을 불러오지 못했습니다."}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <EventHeader eventTitle={settings.eventTitle} />
      <RandomBoxPlay
        board={board}
        prizes={settings.prizes}
        onReveal={handleReveal}
        onReset={handleReset}
      />
    </div>
  );
}
