import type { Metadata } from "next";
import { ScreenHeader } from "@/components/ScreenHeader";
import { FitnessPreview } from "@/modules/fitness/FitnessPreview";

export const metadata: Metadata = { title: "Fitness" };

export default function FitnessPage() {
  return (
    <>
      <ScreenHeader
        eyebrow="Train, then stretch"
        eyebrowClassName="text-module-fitness"
        title="Fitness"
      />
      <FitnessPreview />
    </>
  );
}
