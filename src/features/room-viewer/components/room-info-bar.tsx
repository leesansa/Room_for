import type { Floorplan } from "@/domain/schema/floorplan";

export function RoomInfoBar({ floorplan }: { floorplan: Floorplan }) {
  const facts = [
    ["도면", floorplan.name],
    ["면적 (욕실 포함)", `${floorplan.nominalAreaSqm} m²`],
    ["천장 높이", `${floorplan.ceilingHeight} m`],
  ] as const;
  return (
    <dl className="grid grid-cols-3 divide-x divide-surface/60 bg-accent py-4 text-surface lg:py-6">
      {facts.map(([label, value]) => (
        <div key={label} className="px-3 sm:px-6 lg:px-12">
          <dt className="text-[0.8125rem] font-medium whitespace-nowrap lg:text-lg">{label}</dt>
          <dd className="mt-0.5 text-xl font-extrabold whitespace-nowrap lg:text-[2rem] lg:leading-tight">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
