import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-xs border px-1.5 py-0.5 text-xs leading-none font-medium whitespace-nowrap [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        /** 状态 pill：surface-2 底 + Ink Secondary */
        secondary: "rounded-full border-transparent bg-surface-2 text-ink-secondary",
        outline: "border-hairline text-muted-foreground",
        /** 热度徽章：Accent 12% 底 + Accent 文字 + 4px 圆角 */
        heat: "border-transparent bg-primary/12 text-heat",
        /** AI / 中性标记：surface-2 + hairline，不抢主色 */
        ai: "border-hairline bg-surface-2 text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
