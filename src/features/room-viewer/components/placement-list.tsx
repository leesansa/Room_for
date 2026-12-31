import type { Layout } from "@/domain/schema/layout";

export function PlacementList({ placements }: { placements: Layout["placements"] }) {
  return (
    <section aria-labelledby="placement-heading">
      <h2 id="placement-heading" className="text-2xl font-extrabold lg:text-[1.75rem]">가구 배치</h2>
      <dl className="mt-4 border-t border-line">
        {placements.map(({ itemId, name, location }) => (
          <div key={itemId} className="grid grid-cols-[45%_1fr] border-b border-line px-3 py-3.5 text-lg lg:py-3">
            <dt className="font-bold">{name}</dt>
            <dd>{location}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
