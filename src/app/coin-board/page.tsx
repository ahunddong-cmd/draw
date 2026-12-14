import { cookies } from "next/headers";
import CoinBoardGate from "@/components/CoinBoardGate";
import CoinPriceBoard from "@/components/CoinPriceBoard";
import { COIN_BOARD_ACCESS_COOKIE, hasCoinBoardAccess } from "@/lib/auth";

// 빗썸라운지 대형 디스플레이용 코인 시세 현황판 (1920×1080 기준, 화면 크기에 맞춰 확대/축소)
// 비밀번호를 입력한 기기에서만 현황판이 열린다.
export default async function CoinBoardPage() {
  const cookieStore = await cookies();
  if (!hasCoinBoardAccess(cookieStore.get(COIN_BOARD_ACCESS_COOKIE)?.value)) {
    return <CoinBoardGate />;
  }
  return <CoinPriceBoard />;
}
