import CoinBoardSettingsForm from "@/components/CoinBoardSettingsForm";

// 코인 시세판에 표시할 코인과 아이콘을 운영자가 바꾸는 화면
export default function CoinBoardSettingsPage() {
  return (
    <div className="flex flex-1 flex-col">
      <CoinBoardSettingsForm />
    </div>
  );
}
