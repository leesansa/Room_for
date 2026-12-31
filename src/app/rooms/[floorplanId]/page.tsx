import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoomViewer } from "@/features/room-viewer/room-viewer";
import { buildPageTitle, resolveVariant } from "@/features/room-viewer/url-state";
import { getRoomBundle } from "@/server/catalog";

type RoomPageProps = {
  params: Promise<{ floorplanId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: RoomPageProps): Promise<Metadata> {
  const bundle = await getRoomBundle((await params).floorplanId);
  if (!bundle) return {};
  const { preset } = resolveVariant(await searchParams, bundle.variants);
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

export default async function RoomPage({ params, searchParams }: RoomPageProps) {
  const { floorplanId } = await params;
  const bundle = await getRoomBundle(floorplanId);
  if (!bundle) notFound();
  const { preset } = resolveVariant(await searchParams, bundle.variants);
  return <RoomViewer key={floorplanId} bundle={bundle} initial={{ presetId: preset.id }} />;
}
