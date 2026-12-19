import { useEffect, useState } from "react";
import { isDataStale } from "@/lib/format";

interface FreshnessNoticeProps {
  generatedAt: string;
}

/**
 * 数据过期提示：静态站抓取时间写死在构建产物里，浏览时若距抓取已超过 6 小时就提示一下。
 * 首屏按未过期渲染（与服务端一致），挂载后在客户端判断。
 */
export function FreshnessNotice({ generatedAt }: FreshnessNoticeProps) {
  const [stale, setStale] = useState(false);

  useEffect(() => {
    const check = () => setStale(isDataStale(generatedAt));
    check();
    const timer = window.setInterval(check, 10 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [generatedAt]);

  if (!stale) return null;

  return (
    <div role="status" className="border-t border-amber-500/20 bg-amber-500/10">
      <p className="mx-auto max-w-7xl px-4 py-1.5 text-xs leading-relaxed text-amber-500">
        数据可能过期：最近一次抓取已超过 6 小时，内容可能不是最新。
      </p>
    </div>
  );
}
