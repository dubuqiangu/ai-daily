// 日期工具：归档与日报日期统一按 Asia/Shanghai 计算
const SHANGHAI_TIME_ZONE = "Asia/Shanghai";

const shanghaiDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: SHANGHAI_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const shanghaiDateTimeFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: SHANGHAI_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** 返回 Asia/Shanghai 当天的 YYYY-MM-DD */
export function dateStampShanghai(date: Date = new Date()): string {
  return shanghaiDateFormatter.format(date);
}

/** 返回 Asia/Shanghai 时区的 "YYYY-MM-DD HH:mm" */
export function formatShanghaiDateTime(input: Date | string = new Date()): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "";
  const parts = shanghaiDateTimeFormatter.formatToParts(date);
  const pickPart = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${pickPart("year")}-${pickPart("month")}-${pickPart("day")} ${pickPart("hour")}:${pickPart("minute")}`;
}
