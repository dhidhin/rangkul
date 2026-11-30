import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-[#EAF2FF] text-[#142B4A]",
        blue: "border-[#BFDBFE] bg-[#EAF2FF] text-[#1D4ED8]",
        success: "border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]",
        warning: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
        critical: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
        neutral: "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
