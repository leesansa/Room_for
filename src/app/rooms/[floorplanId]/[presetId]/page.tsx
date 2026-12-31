import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoomViewer } from "@/features/room-viewer/room-viewer";
import { buildPageTitle } from "@/features/room-viewer/url-state";
import { getRoomBundle, listRooms } from "@/server/catalog";

type RoomPageProps = { params: Promise<{ floorplanId: string; presetId: string }> };

export const generateStaticParams = listRooms;

async function getRoom({ params }: RoomPageProps) {
  const { floorplanId, presetId } = await params;
  const bundle = await getRoomBundle(floorplanId);
  const preset = bundle?.variants.find((variant) => variant.preset.id === presetId)?.preset;
  return bundle && preset ? { bundle, preset } : null;
}

export async function generateMetadata(props: RoomPageProps): Promise<Metadata> {
  const room = await getRoom(props);
  if (!room) return {};
  const { bundle, preset } = room;
  const title = buildPageTitle(preset.title, bundle.floorplan.name);
  const description = preset.subtitle;
  // scripts/capture-og.mjs가 만든다. 상대 주소의 도메인은 Next.js가 Vercel 환경 변수로 채운다
  const images = [{ url: `/og/${bundle.floorplan.id}-${preset.id}.jpg`, width: 1200, height: 630, alt: `${preset.title} 배치로 꾸민 ${bundle.floorplan.name}` }];
  return {
    title,
    description,
    openGraph: { title, description, images, type: "website", locale: "ko_KR", siteName: "Room For" },
    twitter: { card: "summary_large_image" },
  };
}

export default async function RoomPage(props: RoomPageProps) {
  const room = await getRoom(props);
  if (!room) notFound();
  return <RoomViewer key={room.bundle.floorplan.id} bundle={room.bundle} initial={{ presetId: room.preset.id }} />;
}
