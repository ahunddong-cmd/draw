// 시세판 테두리를 따라 트리 전구가 켜졌다 꺼졌다 하는 크리스마스 장식.
// 1920×1080 고정 디자인 위에 겹쳐 놓고, 화면 바깥 여백(16px) 안에 전선과 전구를 그린다.

const WIDTH = 1920;
const HEIGHT = 1080;
const INSET = 8; // 화면 끝에서 전선까지 거리 (여백 16px의 가운데)
const SPACING = 46; // 전구 사이 간격
const COLORS = ["#ff3b3b", "#ffd23f", "#3bdc68", "#4da3ff", "#ff8a2a", "#ff5fd2"];

type Bulb = { x: number; y: number; color: string; delay: number };

// 전구 위치는 항상 같아야 서버/브라우저 렌더 결과가 일치하므로 순서대로 계산한다.
function buildBulbs(): Bulb[] {
  const points: { x: number; y: number }[] = [];
  // 위쪽 → 오른쪽 → 아래쪽 → 왼쪽 순서로 시계 방향으로 둘러싼다
  for (let x = INSET + SPACING / 2; x < WIDTH - INSET; x += SPACING) points.push({ x, y: INSET });
  for (let y = INSET + SPACING; y < HEIGHT - INSET; y += SPACING) points.push({ x: WIDTH - INSET, y });
  for (let x = WIDTH - INSET - SPACING / 2; x > INSET; x -= SPACING) points.push({ x, y: HEIGHT - INSET });
  for (let y = HEIGHT - INSET - SPACING; y > INSET; y -= SPACING) points.push({ x: INSET, y });

  return points.map((p, i) => ({
    ...p,
    color: COLORS[i % COLORS.length],
    // 짝·홀 전구가 번갈아 켜지고, 조금씩 어긋나게 해서 실제 트리 전구처럼 반짝이게
    delay: (i % 2) * 0.9 + ((i * 7) % 5) * 0.12,
  }));
}

const BULBS = buildBulbs();

export default function ChristmasLights() {
  return (
    <div className="pointer-events-none absolute inset-0 z-20" aria-hidden>
      {/* 전구를 잇는 전선 */}
      <div
        className="absolute rounded-[10px] border-2 border-[#1f4d2b]"
        style={{ inset: INSET - 1 }}
      />
      {BULBS.map((b, i) => (
        <span
          key={i}
          className="xmas-bulb absolute"
          style={{
            left: b.x - 5,
            top: b.y - 7,
            background: b.color,
            boxShadow: `0 0 6px 2px ${b.color}, 0 0 16px 4px ${b.color}88`,
            animationDelay: `${b.delay}s`,
          }}
        />
      ))}
    </div>
  );
}
