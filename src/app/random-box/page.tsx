"use client";

import { useEffect, useState } from "react";
import RandomBoxSettingsForm from "@/components/RandomBoxSettingsForm";
import RandomBoxPlay from "@/components/RandomBoxPlay";
import EventHeader from "@/components/EventHeader";
import { generateBoxes, type RandomBoxCell, type RandomBoxSettings } from "@/lib/random-box";

// 다른 게임 세션과 키가 겹치지 않도록 랜덤박스만의 로컬 저장 키를 따로 쓴다.
const SESSION_STORAGE_KEY = "random-box:session";

type Session = {
  settings: RandomBoxSettings;
  board: RandomBoxCell[];
};

export default function RandomBoxPage() {
  const [settings, setSettings] = useState<RandomBoxSettings | null>(null);
  const [board, setBoard] = useState<RandomBoxCell[] | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  // 마운트 시 1회, 저장된 진행 중인 랜덤박스가 있으면 복원한다.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Session;
        if (saved.settings && saved.board) {
          // localStorage는 마운트 후에만 읽을 수 있어 effect 안에서 최초 1회만 복원한다.
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setSettings(saved.settings);
          setBoard(saved.board);
        }
      }
    } catch {
      // 저장된 값이 손상되었으면 무시하고 설정 화면부터 새로 시작한다.
    } finally {
      setIsHydrated(true);
    }
  }, []);

  // 진행 중인 랜덤박스가 바뀔 때마다(시작, 박스 개봉) 저장하고, 초기화되면 지운다.
  useEffect(() => {
    if (!isHydrated) return;
    if (settings && board) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ settings, board }));
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  }, [settings, board, isHydrated]);

  function handleStart(newSettings: RandomBoxSettings) {
    setSettings(newSettings);
    setBoard(generateBoxes(newSettings));
  }

  function handleReveal(id: number) {
    setBoard((prev) =>
      prev
        ? prev.map((cell) => (cell.id === id ? { ...cell, revealed: true } : cell))
        : prev,
    );
  }

  function handleReset() {
    setBoard(null); // PIN 확인은 RandomBoxPlay에서 이미 통과한 뒤 호출된다.
  }

  if (!isHydrated) {
    return <div className="flex flex-1 flex-col" />;
  }

  return (
    <div className="flex flex-1 flex-col">
      <EventHeader eventTitle={settings?.eventTitle} />
      {board && settings ? (
        <RandomBoxPlay
          board={board}
          prizes={settings.prizes}
          onReveal={handleReveal}
          onReset={handleReset}
        />
      ) : (
        <RandomBoxSettingsForm onStart={handleStart} />
      )}
    </div>
  );
}
