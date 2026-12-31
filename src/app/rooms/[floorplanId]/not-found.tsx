import Link from "next/link";

export default function RoomNotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 p-6 text-center">
      <h1 className="text-3xl font-extrabold">없는 도면이에요</h1>
      <p>주소가 바뀌었거나 잘못 입력되었을 수 있어요.</p>
      <Link href="/" className="flex min-h-11 items-center rounded-lg bg-accent px-5 font-bold text-surface">6평 원룸 보러 가기</Link>
    </main>
  );
}
