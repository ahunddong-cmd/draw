import CoinBoardEventsForm from "@/components/CoinBoardEventsForm";

// 코인 시세판에 노출할 빗썸 이벤트를 운영자가 등록하는 화면
export default function CoinBoardSettingsPage() {
  return (
    <div className="flex flex-1 flex-col">
      <CoinBoardEventsForm />
    </div>
  );
}
