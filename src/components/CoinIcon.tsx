"use client";

import { useState } from "react";
import { coinIconUrl } from "@/lib/coin-board";

// 이미지가 없거나 못 불러올 때 쓰는 원형 글자 배지 색 (없는 코인은 빗썸 오렌지)
const COIN_COLORS: Record<string, string> = {
  BTC: "#f7931a",
  ETH: "#627eea",
  BNB: "#f3ba2f",
  XRP: "#23292f",
  TRX: "#eb0029",
  SOL: "#9945ff",
  DOGE: "#c2a633",
  USDT: "#26a17b",
  WLD: "#3a3a3a",
  ADA: "#0033ad",
  PENGU: "#7fb5ff",
  SHIB: "#e42d04",
  PEPE: "#3d9b37",
  XLM: "#14b6e7",
};

type Props = {
  symbol: string;
  size: number;
  icons: Record<string, string>; // 운영자가 올린 아이콘
};

export default function CoinIcon({ symbol, size, icons }: Props) {
  const src = coinIconUrl(symbol, icons);
  // 주소가 바뀌면 실패 상태를 새로 시작하도록 key로 다시 마운트한다.
  return <CoinIconImage key={src} src={src} symbol={symbol} size={size} />;
}

function CoinIconImage({ src, symbol, size }: { src: string; symbol: string; size: number }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        className="flex shrink-0 items-center justify-center rounded-full font-bold text-white"
        style={{
          width: size,
          height: size,
          fontSize: size * 0.42,
          background: COIN_COLORS[symbol] ?? "#f37321",
        }}
      >
        {symbol.slice(0, 1)}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element -- 빗썸 이미지 서버·업로드 아이콘 등 외부 URL이고, 실패 시 글자 배지로 바꿔야 해서 일반 img를 쓴다
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      onError={() => setFailed(true)}
      // 서버 렌더링된 이미지는 React가 붙기 전에 이미 실패했을 수 있어, 붙는 순간에도 한 번 확인한다.
      ref={(el) => {
        if (el && el.complete && el.naturalWidth === 0) setFailed(true);
      }}
      className="shrink-0 rounded-full object-contain"
      style={{ width: size, height: size }}
    />
  );
}
