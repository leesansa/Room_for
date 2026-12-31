import type { Metadata } from "next";
import Link from "next/link";
import type { ModelLicense } from "@/domain/schema/asset";
import { listModelCredits } from "@/server/catalog";

export const metadata: Metadata = {
  title: "가구 모델 출처 | Room For",
  description: "Room For에 쓰인 3D 가구 모델의 제작자와 라이선스입니다.",
};

const LICENSES: Record<ModelLicense["type"], { name: string; url: string }> = {
  "CC0-1.0": { name: "CC0 1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/deed.ko" },
  "CC-BY-4.0": { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/deed.ko" },
};

const LINK_CLASS = "inline-flex min-h-11 items-center underline underline-offset-4";

export default async function CreditsPage() {
  const credits = await listModelCredits();
  return (
    <main className="mx-auto max-w-2xl px-4 py-10 lg:py-16">
      <h1 className="text-[2.25rem] leading-tight font-black tracking-tight">가구 모델 출처</h1>
      <p className="mt-4">아래 가구는 공개된 3D 모델을 쓰고, 방에 맞게 크기와 방향, 색을 바꿨어요. 나머지 가구는 직접 만들었어요.</p>
      <ul className="mt-8 border-t border-line">
        {credits.map(({ license, itemNames }) => (
          <li key={JSON.stringify(license)} className="border-b border-line py-5">
            <h2 className="text-xl font-bold">{license.title}</h2>
            <p className="mt-1">제작 {license.author}</p>
            <p className="mt-1">{itemNames.join(", ")}</p>
            <p className="mt-1 flex flex-wrap gap-x-6">
              <a href={license.sourceUrl} className={LINK_CLASS}>원본 보기</a>
              <a href={LICENSES[license.type].url} className={LINK_CLASS}>{LICENSES[license.type].name} 라이선스</a>
            </p>
          </li>
        ))}
      </ul>
      <Link href="/" className="mt-8 inline-flex min-h-11 items-center rounded-lg bg-accent px-5 font-bold text-surface">방 보러 가기</Link>
    </main>
  );
}
