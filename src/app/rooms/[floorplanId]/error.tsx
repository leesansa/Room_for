"use client";

export default function RoomError({ reset }: { reset: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 p-6 text-center">
      <h1 className="text-3xl font-extrabold">방을 불러오지 못했어요</h1>
      <p>잠시 후 다시 시도해 주세요.</p>
      <button type="button" onClick={reset} className="min-h-11 rounded-lg bg-accent px-5 font-bold text-surface">다시 시도</button>
    </main>
  );
}
