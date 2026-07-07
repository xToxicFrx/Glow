import { Card } from "@/components/ui/Card";
import { ListRow, SoonPill } from "@/components/ui/ListRow";
import { CameraIcon } from "@/components/icons";

export function StylePreview() {
  return (
    <>
      <button
        type="button"
        disabled
        className="flex h-52 w-full flex-col items-center justify-center gap-2.5 rounded-3xl border border-dashed"
      >
        <CameraIcon size={27} className="text-label-3" />
        <span className="text-body text-label-2">Add today’s fit</span>
        <span className="text-caption2 text-label-3">
          Camera & private grid — phase 3
        </span>
      </button>

      <Card className="mt-6 divide-y">
        <ListRow
          title="Fit timeline"
          detail="Every fit, chronological, yours only"
          trailing={<SoonPill />}
          disabled
        />
        <ListRow
          title="Wishlist"
          detail="Name, link, priority"
          trailing={<SoonPill />}
          disabled
        />
        <ListRow
          title="Signature pieces"
          detail="The short list that defines the look"
          trailing={<SoonPill />}
          disabled
        />
        <ListRow
          title="Sewing projects"
          detail="Planning → cutting → sewing → done"
          trailing={<SoonPill />}
          disabled
        />
      </Card>
    </>
  );
}
