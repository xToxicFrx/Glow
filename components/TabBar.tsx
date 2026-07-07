"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { springSnappy } from "@/lib/motion";
import { cn } from "@/lib/cn";
import {
  DropletIcon,
  DumbbellIcon,
  LeafIcon,
  ShirtIcon,
  SunIcon,
} from "@/components/icons";

const TABS = [
  { href: "/today", label: "Today", Icon: SunIcon, active: "text-glow" },
  { href: "/style", label: "Style", Icon: ShirtIcon, active: "text-module-style" },
  { href: "/skin", label: "Skin", Icon: DropletIcon, active: "text-module-skin" },
  { href: "/fitness", label: "Fitness", Icon: DumbbellIcon, active: "text-module-fitness" },
  { href: "/nutrition", label: "Nutrition", Icon: LeafIcon, active: "text-module-nutrition" },
] as const;

export function TabBar() {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 border-t bg-[rgba(22,22,24,0.78)] backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex max-w-[480px] items-stretch px-2 pb-safe-b">
        {TABS.map(({ href, label, Icon, active }) => {
          const isActive = pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex flex-1 flex-col items-center gap-[3px] pb-2 pt-2.5",
                isActive ? active : "text-label-3",
              )}
            >
              <motion.span whileTap={{ scale: 0.85 }} transition={springSnappy}>
                <Icon size={25} strokeWidth={isActive ? 2 : 1.8} />
              </motion.span>
              <span className="text-caption2 font-medium tracking-normal">
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
