import { redirect } from "next/navigation";
import { DEFAULT_FLOORPLAN_ID, DEFAULT_PRESET_ID } from "@/server/catalog";

// 도면이 하나뿐이라 목록 화면 없이 바로 보여 준다
export default function HomePage() {
  redirect(`/rooms/${DEFAULT_FLOORPLAN_ID}/${DEFAULT_PRESET_ID}`);
}
