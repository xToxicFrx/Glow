"use client";

import { useEffect, useState } from "react";
import { TrashIcon, XIcon } from "@/components/icons";

/**
 * Two-tap delete: first tap arms ("Delete?"), second confirms; disarms
 * itself after 3s. Replaces browser confirm() dialogs, which feel foreign
 * inside the app shell.
 */
export function DeleteButton({
  onConfirm,
  label = "Delete?",
}: {
  onConfirm: () => void;
  label?: string;
}) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  if (armed) {
    return (
      <span className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onConfirm}
          className="rounded-md bg-red px-2 py-1 text-caption font-semibold text-white"
        >
          {label}
        </button>
        <button
          type="button"
          aria-label="Cancel"
          onClick={() => setArmed(false)}
          className="flex size-7 items-center justify-center rounded-full text-label-3"
        >
          <XIcon size={15} />
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-label="Delete"
      onClick={() => setArmed(true)}
      className="flex size-8 shrink-0 items-center justify-center rounded-full text-label-3"
    >
      <TrashIcon size={17} />
    </button>
  );
}
