import type { Metadata } from "next";
import { MyHome } from "@/features/room-viewer/my-home";
import { getFurnitureAssets } from "@/server/catalog";

export const metadata: Metadata = {
  title: "도면으로 우리 집 만들기 | Room For",
  description: "평면도와 전용면적을 넣으면 우리 집을 3D로 만들어 보여 드려요.",
};

export default async function MyHomePage() {
  // 빌드할 때 정해지므로 키를 넣은 뒤에는 다시 배포해야 한다
  return <MyHome assets={await getFurnitureAssets()} isReady={Boolean(process.env.GEMINI_API_KEY)} />;
}
