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
  return { title, description: preset.subtitle, openGraph: { title, description: preset.subtitle } };
}

export default async function RoomPage({ params, searchParams }: RoomPageProps) {
  const { floorplanId } = await params;
  const bundle = await getRoomBundle(floorplanId);
  if (!bundle) notFound();
  const { preset } = resolveVariant(await searchParams, bundle.variants);
  return <RoomViewer key={floorplanId} bundle={bundle} initial={{ presetId: preset.id }} />;
}
