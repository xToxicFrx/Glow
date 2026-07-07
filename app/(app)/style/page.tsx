import type { Metadata } from "next";
import { ScreenHeader } from "@/components/ScreenHeader";
import { StylePreview } from "@/modules/style/StylePreview";

export const metadata: Metadata = { title: "Style" };

export default function StylePage() {
  return (
    <>
      <ScreenHeader
        eyebrow="What you wore"
        eyebrowClassName="text-module-style"
        title="Style"
      />
      <StylePreview />
    </>
  );
}
