"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import PinModal from "@/components/PinModal";
import { verifyAdminPin } from "@/lib/admin-client";
import CoinIcon from "@/components/CoinIcon";
import {
  BOARD_SKINS,
  DEFAULT_BOARD_CONFIG,
  MAX_PRESS_ITEMS,
  MAX_PRESS_TITLE_LENGTH,
  boardMarkets,
  createEmptyPress,
  fetchKoreanNames,
  type BoardConfig,
  type PressItem,
} from "@/lib/coin-board";

type MarketOption = { market: string; label: string };

// 코인 시세판의 화면 스킨, 표시할 코인(메인 1·차트 6·목록 7), 코인 아이콘, 하단 빗썸 보도자료를 운영자가 바꾸는 화면.
// 코드 수정·배포 없이 바꿀 수 있고, 켜져 있는 시세판에는 5분 안에 반영된다.
export default function CoinBoardSettingsForm() {
  const [pin, setPin] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [isCheckingPin, setIsCheckingPin] = useState(false);
  const [config, setConfig] = useState<BoardConfig>(DEFAULT_BOARD_CONFIG);
  const [options, setOptions] = useState<MarketOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingSymbol, setUploadingSymbol] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  // 현재 저장된 구성과, 고를 수 있는 빗썸 원화 마켓 목록을 함께 불러온다.
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/coin-board/config", { cache: "no-store" }).then((res) => res.json()),
      fetchKoreanNames(),
    ])
      .then(([data, names]: [{ config?: BoardConfig }, Map<string, string>]) => {
        if (cancelled) return;
        if (data.config) setConfig(data.config);
        setOptions(
          [...names.entries()]
            .filter(([market]) => market.startsWith("KRW-"))
            .map(([market, name]) => ({ market, label: `${name} (${market.replace("KRW-", "")})` }))
            .sort((a, b) => a.label.localeCompare(b.label, "ko")),
        );
      })
      .catch(() => {
        if (!cancelled) setMessage({ type: "error", text: "설정을 불러오지 못했습니다." });
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function setListItem(key: "chartCoins" | "listCoins", index: number, market: string) {
    setConfig((prev) => ({
      ...prev,
      [key]: prev[key].map((m, i) => (i === index ? market : m)),
    }));
  }

  async function handleIconUpload(symbol: string, file: File) {
    if (!pin) return;
    setUploadingSymbol(symbol);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append("pin", pin);
      formData.append("symbol", symbol);
      formData.append("file", file);
      const res = await fetch("/api/coin-board/upload-icon", { method: "POST", body: formData });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? "업로드에 실패했습니다.");
      setConfig((prev) => ({ ...prev, icons: { ...prev.icons, [symbol]: data.url! } }));
      setMessage({ type: "ok", text: `${symbol} 아이콘을 올렸습니다. [저장]을 눌러야 시세판에 반영됩니다.` });
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "업로드에 실패했습니다." });
    } finally {
      setUploadingSymbol(null);
    }
  }

  function updatePress(id: string, patch: Partial<PressItem>) {
    setConfig((prev) => ({
      ...prev,
      press: prev.press.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  }

  function resetIcon(symbol: string) {
    setConfig((prev) => {
      const icons = { ...prev.icons };
      delete icons[symbol];
      return { ...prev, icons };
    });
  }

  async function handleSave() {
    if (!pin) return;
    const markets = [config.mainCoin, ...config.chartCoins, ...config.listCoins];
    if (new Set(markets).size !== markets.length) {
      setMessage({ type: "error", text: "같은 코인이 두 번 이상 선택되어 있습니다. 모두 다른 코인으로 골라주세요." });
      return;
    }
    // 서버는 제목·날짜가 빠진 보도자료를 조용히 버리므로, 저장 전에 미리 알려준다.
    if (config.press.some((p) => !p.title.trim() || !p.date)) {
      setMessage({ type: "error", text: "보도자료마다 날짜와 제목을 모두 입력하거나, 빈 항목은 삭제해주세요." });
      return;
    }
    setIsSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/coin-board/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin, config }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "저장에 실패했습니다.");
      setMessage({ type: "ok", text: "저장했습니다. 켜져 있는 시세판에는 5분 안에 반영됩니다." });
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "저장에 실패했습니다." });
    } finally {
      setIsSaving(false);
    }
  }

  // 화면 진입 시 서버에 비밀번호를 확인받고, 저장·업로드 때도 서버가 다시 확인한다.
  async function handlePinSubmit(value: string) {
    setIsCheckingPin(true);
    const error = await verifyAdminPin(value);
    setIsCheckingPin(false);
    if (error) {
      setPinError(error);
      return;
    }
    setPinError(null);
    setPin(value);
  }

  if (!pin) {
    return (
      <PinModal
        onSubmit={handlePinSubmit}
        onCancel={() => window.history.back()}
        error={pinError}
        isSubmitting={isCheckingPin}
      />
    );
  }

  const selectClass =
    "w-full rounded-lg border border-orange-500/30 bg-[#120b05] px-3 py-2 text-white";

  const marketSelect = (value: string, onChange: (market: string) => void) => (
    <select className={selectClass} value={value} onChange={(e) => onChange(e.target.value)}>
      {/* 목록에 없는 값(상장 폐지 등)도 현재 값이 사라지지 않게 보여준다 */}
      {!options.some((o) => o.market === value) && <option value={value}>{value}</option>}
      {options.map((o) => (
        <option key={o.market} value={o.market}>
          {o.label}
        </option>
      ))}
    </select>
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">코인 시세판 관리</h1>
        <Link href="/coin-board" className="text-sm text-orange-400 underline">
          시세판 보기
        </Link>
      </div>

      {isLoading ? (
        <p className="text-slate-400">불러오는 중…</p>
      ) : (
        <>
          <section className="flex flex-col gap-3 rounded-2xl border border-orange-500/20 bg-[#1f140a]/60 p-5">
            <h2 className="font-semibold text-orange-400">화면 스킨</h2>
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="화면 스킨">
              {BOARD_SKINS.map((skin) => {
                const selected = config.skin === skin.value;
                return (
                  <button
                    key={skin.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setConfig((prev) => ({ ...prev, skin: skin.value }))}
                    className={`flex flex-col items-start gap-3 rounded-xl border-2 p-4 text-left transition-colors ${
                      selected ? "border-orange-400 bg-orange-500/10" : "border-slate-700 bg-[#120b05] hover:border-slate-500"
                    }`}
                  >
                    {/* 시세판과 같은 어두운 바탕에 로고 미리보기 */}
                    <div className="flex h-24 w-full items-center justify-center rounded-lg bg-[#0b0b0d]">
                      <Image src={skin.logo} alt="" width={200} height={80} className="h-16 w-auto" />
                    </div>
                    <span className="flex items-center gap-2 font-semibold text-white">
                      <span
                        className={`h-4 w-4 rounded-full border-2 ${
                          selected ? "border-orange-400 bg-orange-400" : "border-slate-500"
                        }`}
                      />
                      {skin.label}
                    </span>
                    <span className="text-sm text-slate-400">{skin.description}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border border-orange-500/20 bg-[#1f140a]/60 p-5">
            <h2 className="font-semibold text-orange-400">메인 차트 (왼쪽 위 큰 차트)</h2>
            {marketSelect(config.mainCoin, (market) => setConfig((prev) => ({ ...prev, mainCoin: market })))}
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border border-orange-500/20 bg-[#1f140a]/60 p-5">
            <h2 className="font-semibold text-orange-400">차트 카드 6개 (메인 아래)</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {config.chartCoins.map((market, i) => (
                <div key={i}>{marketSelect(market, (m) => setListItem("chartCoins", i, m))}</div>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border border-orange-500/20 bg-[#1f140a]/60 p-5">
            <h2 className="font-semibold text-orange-400">오른쪽 주요 코인 목록 7개</h2>
            <p className="text-sm text-slate-400">
              신규 상장·급등 TOP 목록은 빗썸 시세로 자동으로 채워지므로 따로 고를 필요가 없습니다.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {config.listCoins.map((market, i) => (
                <div key={i}>{marketSelect(market, (m) => setListItem("listCoins", i, m))}</div>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border border-orange-500/20 bg-[#1f140a]/60 p-5">
            <h2 className="font-semibold text-orange-400">코인 아이콘</h2>
            <p className="text-sm text-slate-400">
              기본으로 빗썸 이미지 서버의 아이콘을 쓰고, 없으면 글자 배지로 표시됩니다. 아이콘이 없거나
              바꾸고 싶은 코인은 이미지를 올려주세요.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {boardMarkets(config).map((market) => {
                const symbol = market.replace("KRW-", "");
                const hasCustom = Boolean(config.icons[symbol]);
                return (
                  <div key={market} className="flex items-center gap-3 rounded-lg bg-[#120b05] px-3 py-2">
                    <CoinIcon symbol={symbol} size={32} icons={config.icons} />
                    <span className="flex-1 text-white">{symbol}</span>
                    <label className="cursor-pointer text-sm text-orange-300 underline">
                      {uploadingSymbol === symbol ? "올리는 중…" : "아이콘 올리기"}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingSymbol !== null}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleIconUpload(symbol, file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {hasCustom && (
                      <button type="button" onClick={() => resetIcon(symbol)} className="text-sm text-slate-400 underline">
                        기본으로
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border border-orange-500/20 bg-[#1f140a]/60 p-5">
            <h2 className="font-semibold text-orange-400">하단 빗썸 보도자료 (최대 {MAX_PRESS_ITEMS}개)</h2>
            <p className="text-sm text-slate-400">
              시세판 맨 아래 띠에 최신 날짜 순으로 흘러갑니다. 새 보도자료는{" "}
              <a href="https://feed.bithumb.com/press" target="_blank" rel="noreferrer" className="text-orange-300 underline">
                빗썸 보도자료 페이지
              </a>
              에서 제목을 복사해 넣어주세요. 비워 두면 환영 문구가 나옵니다.
            </p>
            {config.press.map((item, index) => (
              <div key={item.id} className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={item.date}
                  onChange={(e) => updatePress(item.id, { date: e.target.value })}
                  className="w-40 rounded-lg border border-orange-500/30 bg-[#120b05] px-3 py-2 text-white [color-scheme:dark]"
                  aria-label={`보도자료 ${index + 1} 날짜`}
                />
                <input
                  value={item.title}
                  maxLength={MAX_PRESS_TITLE_LENGTH}
                  onChange={(e) => updatePress(item.id, { title: e.target.value })}
                  placeholder="보도자료 제목"
                  className="min-w-0 flex-1 rounded-lg border border-orange-500/30 bg-[#120b05] px-3 py-2 text-white placeholder:text-slate-500"
                  aria-label={`보도자료 ${index + 1} 제목`}
                />
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({ ...prev, press: prev.press.filter((p) => p.id !== item.id) }))
                  }
                  className="rounded-lg border border-red-500/50 px-3 py-2 text-sm text-red-400"
                >
                  삭제
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setConfig((prev) => ({ ...prev, press: [createEmptyPress(), ...prev.press] }))}
              disabled={config.press.length >= MAX_PRESS_ITEMS}
              className="rounded-xl border border-dashed border-orange-500/50 py-3 text-orange-300 disabled:opacity-40"
            >
              {config.press.length >= MAX_PRESS_ITEMS
                ? `최대 ${MAX_PRESS_ITEMS}개입니다. 오래된 항목을 삭제한 뒤 추가하세요`
                : "+ 보도자료 추가"}
            </button>
          </section>
        </>
      )}

      {message && (
        <p className={`text-sm font-medium ${message.type === "ok" ? "text-emerald-400" : "text-red-400"}`}>
          {message.text}
        </p>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          // 코인 선택만 기본값으로 되돌리고, 올린 아이콘·입력한 보도자료·스킨은 그대로 둔다.
          onClick={() =>
            setConfig((prev) => ({ ...DEFAULT_BOARD_CONFIG, icons: prev.icons, press: prev.press, skin: prev.skin }))
          }
          disabled={isSaving || isLoading}
          className="rounded-full border border-slate-600 px-6 py-3 text-slate-200"
        >
          기본 코인 구성으로
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving || isLoading}
          className="flex-1 rounded-full bg-orange-500 py-3 text-lg font-semibold text-white shadow-[0_0_15px_rgba(249,115,22,0.4)] disabled:bg-orange-500/50"
        >
          {isSaving ? "저장 중…" : "저장"}
        </button>
      </div>
    </div>
  );
}
