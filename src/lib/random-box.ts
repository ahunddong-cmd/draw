export const MIN_BOXES = 1;
export const MAX_BOXES = 30;
export const MAX_PRIZES = 10;

export type RandomBoxPrize = {
  id: string;
  name: string; // 굿즈명 (예: "빗썸 텀블러")
  quantity: number; // 이 굿즈가 들어있는 박스 개수
  imageUrl: string | null; // 당첨(박스 개봉) 시 보여줄 굿즈 이미지 URL (Supabase Storage)
};

export type RandomBoxSettings = {
  eventTitle: string; // 로고 아래에 노출할 행사 문구 (예: "X사 미팅")
  boxCount: number; // 전체 박스 개수 (기본 10개)
  prizes: RandomBoxPrize[];
};

export type RandomBoxCell = {
  id: number;
  prizeId: string; // 이 박스를 열면 나올 굿즈. 랜덤박스는 꽝이 없고 항상 당첨이다.
  revealed: boolean;
};

export function totalPrizeQuantity(prizes: RandomBoxPrize[]): number {
  return prizes.reduce((sum, prize) => sum + prize.quantity, 0);
}

export function isRandomBoxSettingsValid(settings: RandomBoxSettings): boolean {
  const { boxCount, prizes } = settings;
  if (boxCount < MIN_BOXES || boxCount > MAX_BOXES) return false;
  if (prizes.length === 0 || prizes.length > MAX_PRIZES) return false;
  if (prizes.some((prize) => prize.name.trim() === "" || prize.quantity <= 0)) return false;
  // 랜덤박스는 꽝이 없어서, 등록한 굿즈 수량 합이 박스 개수와 정확히 같아야 한다.
  return totalPrizeQuantity(prizes) === boxCount;
}

// Fisher-Yates 셔플로 배열을 무작위로 섞는다.
function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// 설정값을 바탕으로 굿즈가 무작위 배치된 박스 목록을 생성한다.
export function generateBoxes(settings: RandomBoxSettings): RandomBoxCell[] {
  const prizeIds: string[] = [];

  settings.prizes.forEach((prize) => {
    for (let i = 0; i < prize.quantity; i += 1) {
      prizeIds.push(prize.id);
    }
  });

  return shuffle(prizeIds).map((prizeId, index) => ({
    id: index,
    prizeId,
    revealed: false,
  }));
}

// 간단한 고유 id 생성기. DB PK가 아니라 업로드 이미지 경로·목록 key 용도라 충돌만 피하면 된다.
export function generateLocalId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
