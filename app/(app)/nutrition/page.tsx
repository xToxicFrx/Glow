import type { Metadata } from "next";
import { ScreenHeader } from "@/components/ScreenHeader";
import { NutritionPreview } from "@/modules/nutrition/NutritionPreview";

export const metadata: Metadata = { title: "Nutrition" };

export default function NutritionPage() {
  return (
    <>
      <ScreenHeader
        eyebrow="Habits, not numbers"
        eyebrowClassName="text-module-nutrition"
        title="Nutrition"
      />
      <NutritionPreview />
    </>
  );
}
