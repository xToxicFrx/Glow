import type { Metadata } from "next";
import { ScreenHeader } from "@/components/ScreenHeader";
import { SkinPreview } from "@/modules/skin/SkinPreview";

export const metadata: Metadata = { title: "Skin" };

export default function SkinPage() {
  return (
    <>
      <ScreenHeader
        eyebrow="Morning & night"
        eyebrowClassName="text-module-skin"
        title="Skin"
      />
      <SkinPreview />
    </>
  );
}
