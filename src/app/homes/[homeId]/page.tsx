import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buildHome } from "@/domain/home/build-home";
import { HomeViewer } from "@/features/room-viewer/home-viewer";
import { getHomeDraft, listHomeIds } from "@/server/catalog";

type HomePageProps = { params: Promise<{ homeId: string }> };

export async function generateStaticParams(): Promise<{ homeId: string }[]> {
  return (await listHomeIds()).map((homeId) => ({ homeId }));
}

export async function generateMetadata({ params }: HomePageProps): Promise<Metadata> {
  const draft = await getHomeDraft((await params).homeId);
  return draft ? { title: `${draft.name} | Room For`, description: "도면에서 읽은 집 전체를 3D로 둘러보고 방마다 크기를 확인해 보세요." } : {};
}

export default async function HomePage({ params }: HomePageProps) {
  const draft = await getHomeDraft((await params).homeId);
  if (!draft) notFound();
  const { areaSqm, areaBasis, source } = draft;
  return <HomeViewer floorplan={buildHome(draft)} draft={{ areaSqm, areaBasis, source }} />;
}
