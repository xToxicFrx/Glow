"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { BoltIcon } from "@/components/icons";
import { QuickLogSheet } from "@/modules/quicklog/QuickLogSheet";
import { springSnappy, springStandard } from "@/lib/motion";
import { tapHaptic } from "@/lib/haptics";

/**
 * The quick-log entry point: a floating button on every tab, opening the
 * bottom-sheet check-in. Sits just above the TabBar, inside the app's
 * 480px column.
 */
export function QuickLogFab() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40">
        <div className="mx-auto flex w-full max-w-[480px] justify-end px-5">
          <motion.button
            type="button"
            aria-label="Quick log"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            whileTap={{ scale: 0.88 }}
            transition={springStandard}
            onClick={() => {
              tapHaptic();
              setOpen(true);
            }}
            className="pointer-events-auto mb-[calc(env(safe-area-inset-bottom)+76px)] flex size-[52px] items-center justify-center rounded-full bg-glow text-black"
          >
            <motion.span whileTap={{ rotate: -8 }} transition={springSnappy}>
              <BoltIcon size={24} strokeWidth={2} />
            </motion.span>
          </motion.button>
        </div>
      </div>
      <QuickLogSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
