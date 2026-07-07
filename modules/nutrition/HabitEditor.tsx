"use client";

import { useTransition } from "react";
import { EditableList, type EditableItem } from "@/components/EditableList";
import {
  addHabit,
  moveHabit,
  removeHabit,
  renameHabit,
} from "@/modules/nutrition/actions";
import { todayISO } from "@/lib/dates";

export function HabitEditor({ items }: { items: EditableItem[] }) {
  const [busy, startTransition] = useTransition();

  return (
    <EditableList
      items={items}
      placeholder="Add a habit"
      busy={busy}
      onAdd={(name) =>
        startTransition(async () => {
          await addHabit({ date: todayISO(), name });
        })
      }
      onRename={(id, name) =>
        startTransition(async () => {
          await renameHabit({ date: todayISO(), id, name });
        })
      }
      onMove={(id, direction) =>
        startTransition(async () => {
          await moveHabit({ date: todayISO(), id, direction });
        })
      }
      onRemove={(id) =>
        startTransition(async () => {
          await removeHabit({ date: todayISO(), id });
        })
      }
    />
  );
}
