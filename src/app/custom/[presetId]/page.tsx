import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CustomRoom } from "@/features/room-viewer/custom-room";
import { buildPageTitle } from "@/features/room-viewer/url-state";
import { DEFAULT_FLOORPLAN_ID, getCustomRoomKit } from "@/server/catalog";

type CustomRoomPageProps = { params: Promise<{ presetId: string }> };

export async function generateStaticParams(): Promise<{ presetId: string }[]> {
  return (await getCustomRoomKit()).presets.map(({ id }) => ({ presetId: id }));
}

async function getPreset({ params }: CustomRoomPageProps) {
  const { presetId } = await params;
  return (await getCustomRoomKit()).presets.find(({ id }) => id === presetId);
}

export async function generateMetadata(props: CustomRoomPageProps): Promise<Metadata> {
  const preset = await getPreset(props);
  if (!preset) return {};
  const title = buildPageTitle(preset.title, "내 원룸");
  const description = "방 크기와 문, 창문 위치를 넣으면 가구를 놓은 3D 방을 만들어 드려요.";
  // 치수마다 그림을 만들 수 없어 같은 프리셋의 예시 방을 쓴다
  const images = [{ url: `/og/${DEFAULT_FLOORPLAN_ID}-${preset.id}.jpg`, width: 1200, height: 630, alt: `${preset.title} 배치로 꾸민 예시 방` }];
  return {
    title,
    description,
    openGraph: { title, description, images, type: "website", locale: "ko_KR", siteName: "Room For" },
    twitter: { card: "summary_large_image" },
  };
}

export default async function CustomRoomPage(props: CustomRoomPageProps) {
  const preset = await getPreset(props);
  if (!preset) notFound();
  const { presets, assets } = await getCustomRoomKit();
  // 치수는 주소의 쿼리에 있어 브라우저에서만 읽는다. 덕분에 페이지는 미리 만들어 캐시된다
  return (
    <Suspense fallback={<p role="status" className="flex min-h-dvh items-center justify-center font-bold">방을 만들고 있어요</p>}>
      <CustomRoom presets={presets} assets={assets} initialPresetId={preset.id} />
    </Suspense>
  );
}
