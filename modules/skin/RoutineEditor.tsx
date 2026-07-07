"use client";

import { useTransition } from "react";
import { EditableList, type EditableItem } from "@/components/EditableList";
import {
  addSkinStep,
  moveSkinStep,
  removeSkinStep,
  renameSkinStep,
} from "@/modules/skin/actions";
import { todayISO } from "@/lib/dates";

export function RoutineEditor({
  timeOfDay,
  items,
}: {
  timeOfDay: "AM" | "PM";
  items: EditableItem[];
}) {
  const [busy, startTransition] = useTransition();
  const date = () => todayISO();

  return (
    <EditableList
      items={items}
      placeholder="Add a step"
      busy={busy}
      onAdd={(name) =>
        startTransition(async () => {
          await addSkinStep({ date: date(), timeOfDay, name });
        })
      }
      onRename={(id, name) =>
        startTransition(async () => {
          await renameSkinStep({ date: date(), id, name });
        })
      }
      onMove={(id, direction) =>
        startTransition(async () => {
          await moveSkinStep({ date: date(), id, timeOfDay, direction });
        })
      }
      onRemove={(id) =>
        startTransition(async () => {
          await removeSkinStep({ date: date(), id });
        })
      }
    />
  );
}
