"use client";

import { motion } from "framer-motion";
import { springGentle } from "@/lib/motion";

// Remounts per navigation → every tab change gets a native-feeling
// spring enter (spec §10). Exit animations aren't worth fighting the
// App Router for in v1.
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={springGentle}
    >
      {children}
    </motion.div>
  );
}
