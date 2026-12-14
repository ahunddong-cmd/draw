// 시세판 테두리를 따라 전구가 켜졌다 꺼졌다 하는 장식 (크리스마스: 색색 전구, 새해: 흰색 전구).
// 1920×1080 고정 디자인 위에 겹쳐 놓고, 화면 바깥 여백(16px) 안에 전선과 전구를 그린다.

const WIDTH = 1920;
const HEIGHT = 1080;
const INSET = 8; // 화면 끝에서 전선까지 거리 (여백 16px의 가운데)
const SPACING = 46; // 전구 사이 간격

type Bulb = { x: number; y: number; delay: number };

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
    // 짝·홀 전구가 번갈아 켜지고, 조금씩 어긋나게 해서 실제 트리 전구처럼 반짝이게
    delay: (i % 2) * 0.9 + ((i * 7) % 5) * 0.12,
  }));
}

const BULBS = buildBulbs();

// colors: 전구 색 목록. 순서대로 돌아가며 칠한다 (한 가지면 모두 같은 색). wire: 전선 색.
export default function ChristmasLights({ colors, wire }: { colors: string[]; wire: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20" aria-hidden>
      {/* 전구를 잇는 전선 */}
      <div
        className="absolute rounded-[10px] border-2"
        style={{ inset: INSET - 1, borderColor: wire }}
      />
      {BULBS.map((b, i) => {
        const color = colors[i % colors.length];
        return (
          <span
            key={i}
            className="xmas-bulb absolute"
            style={{
              left: b.x - 5,
              top: b.y - 7,
              background: color,
              boxShadow: `0 0 6px 2px ${color}, 0 0 16px 4px ${color}88`,
              animationDelay: `${b.delay}s`,
            }}
          />
        );
      })}
    </div>
  );
}
