import { useEffect, useState } from "react";

const churchClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Asuncion",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
  hourCycle: "h23",
});

export function serviceWeekend(now: Date) {
  const parts = churchClock.formatToParts(now);
  const read = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(part => part.type === type)?.value);
  const year = read("year");
  const month = read("month") - 1;
  const day = read("day");
  // Work with civil dates so the visitor's time zone cannot shift the weekend.
  const weekday = new Date(Date.UTC(year, month, day)).getUTCDay();
  const sunday = day + (7 - weekday) % 7;
  const key = (day: number) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
  const sundayDate = new Date(Date.UTC(year, month, sunday));
  const saturdayDate = new Date(Date.UTC(year, month, sunday - 1));
  const periodOf = (date: Date) => ({ year: date.getUTCFullYear(), month: date.getUTCMonth() });
  const elapsed = ((read("hour") * 60 + read("minute")) * 60 + read("second")) * 1000 + now.getMilliseconds();
  return {
    period: periodOf(sundayDate),
    saturdayPeriod: periodOf(saturdayDate),
    dates: new Set([key(sunday - 1), key(sunday)]),
    mainDate: key(weekday === 0 ? sunday : sunday - 1),
    untilMidnight: 86_400_000 - elapsed,
  };
}

export function serviceWeekendPeriod(weekend: ReturnType<typeof serviceWeekend>, day: 'sunday' | 'saturday' = 'sunday') {
  return day === 'saturday' ? weekend.saturdayPeriod : weekend.period;
}

export function weekendDateForYear(weekend: ReturnType<typeof serviceWeekend> | null, year: number) {
  if (!weekend) return;
  const prefix = `${year}-`;
  if (weekend.mainDate.startsWith(prefix)) return weekend.mainDate;
  // A weekend can span two annual calendars.
  return [...weekend.dates].find(date => date.startsWith(prefix));
}

export function useServiceWeekend() {
  const [weekend, setWeekend] = useState<ReturnType<typeof serviceWeekend> | null>(null);

  useEffect(() => {
    let timer: number;
    function refresh() {
      window.clearTimeout(timer);
      const current = serviceWeekend(new Date());
      setWeekend(current);
      timer = window.setTimeout(refresh, current.untilMidnight);
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);

  return weekend;
}
