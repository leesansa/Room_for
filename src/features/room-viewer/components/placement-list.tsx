import { type Clearance, formatClearance } from "@/domain/placement/clearance";
import type { Layout } from "@/domain/schema/layout";

type PlacementListProps = { placements: Layout["placements"]; clearances: readonly Clearance[] };

export function PlacementList({ placements, clearances }: PlacementListProps) {
  const rows = [
    ...placements.map(({ itemId, name, location }) => ({ id: itemId, name, value: location })),
    ...clearances.map(({ id, label, distance }) => ({ id, name: label, value: formatClearance(distance) })),
  ];

  return (
    <section aria-labelledby="placement-heading">
      <h2 id="placement-heading" className="text-2xl font-extrabold lg:text-[1.75rem]">가구 배치</h2>
      <dl className="mt-4 border-t border-line">
        {rows.map(({ id, name, value }) => (
          <div key={id} className="grid grid-cols-[45%_1fr] border-b border-line px-3 py-3.5 text-lg lg:py-3">
            <dt className="font-bold">{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
