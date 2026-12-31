import { notFound, redirect } from "next/navigation";
import { buildRoomPath, type RawQuery } from "@/features/room-viewer/url-state";
import { getRoomBundle } from "@/server/catalog";

type FloorplanPageProps = { params: Promise<{ floorplanId: string }>; searchParams: Promise<RawQuery> };

// 예전에 공유한 ?preset= 링크와 프리셋이 없는 주소를 프리셋 주소로 넘긴다
export default async function FloorplanPage({ params, searchParams }: FloorplanPageProps) {
  const bundle = await getRoomBundle((await params).floorplanId);
  if (!bundle) notFound();
  redirect(buildRoomPath(bundle.floorplan.id, bundle.variants, await searchParams));
}
