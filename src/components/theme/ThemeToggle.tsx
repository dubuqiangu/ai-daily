import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toggleTheme, useTheme } from "@/lib/prefs";

/**
 * 深浅色切换；初始值由 head 内联脚本设置。
 * useTheme 的 server snapshot 固定为 "dark"，SSR 与首屏水合图标一致，水合后再校正为真实主题。
 */
export function ThemeToggle() {
  const theme = useTheme();
  const label = theme === "dark" ? "切换到浅色" : "切换到深色";

  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-10 sm:size-8"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
    >
      {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}
