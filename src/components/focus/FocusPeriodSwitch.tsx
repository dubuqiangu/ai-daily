import { useRef, type ComponentType, type KeyboardEvent } from "react";
import { Calendar, CalendarDays, CalendarRange } from "lucide-react";
import type { FocusPeriod } from "@/lib/focus";
import { cn } from "@/lib/utils";

interface FocusPeriodOption {
  value: FocusPeriod;
  label: string;
  /** 悬停提示：说明三档聚焦榜各自的统计窗口 */
  title: string;
  icon: ComponentType<{ className?: string }>;
}

const PERIOD_OPTIONS: FocusPeriodOption[] = [
  { value: "daily", label: "今日", title: "今日聚焦：按当天归档选出的事件", icon: CalendarDays },
  { value: "weekly", label: "本周", title: "本周聚焦：按近 7 天归档累计选出的事件", icon: CalendarRange },
  { value: "monthly", label: "本月", title: "本月聚焦：按近 30 天归档累计选出的事件", icon: Calendar },
];

interface FocusPeriodSwitchProps {
  value: FocusPeriod;
  onChange: (next: FocusPeriod) => void;
  /** 受控榜单面板的 id，供按钮的 aria-controls 指向 */
  panelId?: string;
}

/**
 * 聚焦榜周期切换（今日 | 本周 | 本月）：三枚 aria-pressed 按钮组成的分段控件。
 * 外观与 TopBoard 的日榜 / 周榜切换保持一致（surface-3 + hairline-strong 描边，8px 圆角容器）；
 * 触控：移动端 40px / 桌面 32px；左右方向键循环切换、Home / End 跳到首尾并移动焦点；focus-visible 沿用 2px ring。
 */
export function FocusPeriodSwitch({ value, onChange, panelId }: FocusPeriodSwitchProps) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number;
    if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + PERIOD_OPTIONS.length) % PERIOD_OPTIONS.length;
    } else if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % PERIOD_OPTIONS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = PERIOD_OPTIONS.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    onChange(PERIOD_OPTIONS[nextIndex].value);
    buttonRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      role="group"
      aria-label="聚焦周期"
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
            aria-controls={panelId}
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
