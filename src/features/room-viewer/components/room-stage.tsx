import dynamic from "next/dynamic";
import type { Clearance } from "@/domain/placement/clearance";
import type { ResolvedItem } from "@/domain/placement/resolve-items";
import type { Floorplan } from "@/domain/schema/floorplan";
import type { RoomVariant } from "@/domain/schema/room-bundle";
import { FloorplanSvg } from "./floorplan-svg";
import { StageFrame } from "./stage-frame";

const ViewerCanvas = dynamic(() => import("../viewer-canvas").then((module) => module.ViewerCanvas), { ssr: false });

type RoomStageProps = {
  floorplan: Floorplan;
  variant: RoomVariant;
  items: readonly ResolvedItem[];
  clearances: readonly Clearance[];
  planLabel: string;
  selectedItemId: string | null;
  onSelectItem: (itemId: string | null) => void;
};

export function RoomStage({ planLabel, onSelectItem, ...room }: RoomStageProps) {
  const { floorplan, variant, items, clearances, selectedItemId } = room;
  return (
    <StageFrame
      fallback={<FloorplanSvg floorplan={floorplan} items={items} clearances={clearances} selectedItemId={selectedItemId} label={planLabel} className="min-h-0 w-full max-w-2xl flex-1" />}
      renderCanvas={(stage) => <ViewerCanvas {...room} {...stage} onSelectItem={onSelectItem} />}
    >
      <ul className="sr-only" aria-label="3D 화면에 표시한 가구">
        {variant.layout.labels.map(({ itemId, text }) => <li key={itemId}>{text}</li>)}
      </ul>
    </StageFrame>
  );
}
