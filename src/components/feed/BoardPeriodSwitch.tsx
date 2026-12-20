import { useRef, type ComponentType, type KeyboardEvent } from "react";
import { CalendarDays, CalendarRange } from "lucide-react";
import { cn } from "@/lib/utils";

export type BoardPeriod = "daily" | "weekly";

interface PeriodOption {
  value: BoardPeriod;
  label: string;
  /** 悬停提示：说明两种榜单各自的排序口径 */
  title: string;
  icon: ComponentType<{ className?: string }>;
}

const PERIOD_OPTIONS: PeriodOption[] = [
  { value: "daily", label: "日榜", title: "按最近一次抓取的来源内热度分排名", icon: CalendarDays },
  { value: "weekly", label: "周榜", title: "按近 7 天归档累计名次分排名", icon: CalendarRange },
];

interface BoardPeriodSwitchProps {
  value: BoardPeriod;
  onChange: (next: BoardPeriod) => void;
}

/**
 * 榜单周期切换（日榜 | 周榜）：两枚 aria-pressed 按钮组成的分段控件。
 * 选中态与分组 chips 同一套外观（surface-3 + hairline-strong 描边），容器用 8px 圆角与胶囊 chips 区分；
 * 触控：移动端 40px / 桌面 32px；左右方向键可切换并移动焦点；focus-visible 沿用 2px ring。
 */
export function BoardPeriodSwitch({ value, onChange }: BoardPeriodSwitchProps) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const step = event.key === "ArrowRight" ? 1 : -1;
    const nextIndex = (index + step + PERIOD_OPTIONS.length) % PERIOD_OPTIONS.length;
    onChange(PERIOD_OPTIONS[nextIndex].value);
    buttonRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      role="group"
      aria-label="榜单周期"
      className="inline-flex shrink-0 rounded-lg border border-hairline bg-surface-1/70 p-0.5"
    >
      {PERIOD_OPTIONS.map((option, index) => {
        const active = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            ref={(element) => {
              buttonRefs.current[index] = element;
            }}
            type="button"
            aria-pressed={active}
            title={option.title}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md px-3 text-xs whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 sm:h-8",
              active
                ? "bg-surface-3 font-medium text-foreground shadow-[inset_0_1px_0_var(--edge-highlight)] ring-1 ring-hairline-strong"
                : "text-muted-foreground hover:bg-surface-2 hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" aria-hidden />
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
