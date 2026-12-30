import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { serviceWeekend, serviceWeekendPeriod, useServiceWeekend, weekendDateForYear } from "@/hooks/use-service-weekend";

describe("Fin de semana de servicios en Asunción", () => {
  afterEach(() => { vi.useRealTimers(); });

  it.each(["14", "18", "19", "20"])("mantiene ambas fechas el %s de diciembre", day => {
    const current = serviceWeekend(new Date(`2026-12-${day}T21:30:00-03:00`));
    expect([...current.dates]).toEqual(["2026-12-19", "2026-12-20"]);
    expect(weekendDateForYear(current, 2026)).toBe(day === "20" ? "2026-12-20" : "2026-12-19");
    expect(weekendDateForYear(current, 2025)).toBeUndefined();
  });

  it("cambia el lunes a medianoche sin recargar", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T02:59:59.999Z"));
    const { result, unmount } = renderHook(useServiceWeekend);
    expect([...result.current!.dates]).toEqual(["2026-12-19", "2026-12-20"]);
    act(() => { vi.advanceTimersByTime(1); });
    expect([...result.current!.dates]).toEqual(["2026-12-26", "2026-12-27"]);
    expect(weekendDateForYear(result.current, 2026)).toBe("2026-12-26");
    unmount();
  });

  it("mantiene el sábado y el domingo aunque pertenezcan a meses o años distintos", () => {
    const acrossMonths = serviceWeekend(new Date("2026-11-01T10:00:00Z"));
    expect([...acrossMonths.dates]).toEqual(["2026-10-31", "2026-11-01"]);
    const acrossYears = serviceWeekend(new Date("2022-12-31T20:00:00Z"));
    expect([...acrossYears.dates]).toEqual(["2022-12-31", "2023-01-01"]);
    expect(weekendDateForYear(acrossYears, 2022)).toBe("2022-12-31");
    expect(weekendDateForYear(acrossYears, 2023)).toBe("2023-01-01");
  });

  it("abre enero desde el lunes posterior al último domingo de diciembre", () => {
    const sunday = serviceWeekend(new Date("2026-12-28T02:59:59.999Z"));
    const monday = serviceWeekend(new Date("2026-12-28T03:00:00Z"));
    expect(sunday.period).toEqual({ year: 2026, month: 11 });
    expect(monday.period).toEqual({ year: 2027, month: 0 });
    expect(monday.saturdayPeriod).toEqual({ year: 2027, month: 0 });
    expect([...monday.dates]).toEqual(["2027-01-02", "2027-01-03"]);
  });
  it("elige el mes de cada día cuando el fin de semana cruza de año", () => {
    const current = serviceWeekend(new Date("2022-12-30T18:00:00Z"));
    expect(serviceWeekendPeriod(current, "saturday")).toEqual({ year: 2022, month: 11 });
    expect(serviceWeekendPeriod(current, "sunday")).toEqual({ year: 2023, month: 0 });
  });
  it("avanza al siguiente año en la pestaña abierta sin recargar", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-28T02:59:59.999Z"));
    const { result, unmount } = renderHook(useServiceWeekend);
    expect(result.current!.period).toEqual({year:2026,month:11});
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current!.period).toEqual({year:2027,month:0});
    unmount();
  });
  it("se actualiza al volver a una pestaña suspendida", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-20T16:00:00Z"));
    const { result, unmount } = renderHook(useServiceWeekend);
    vi.setSystemTime(new Date("2027-01-04T12:00:00Z"));
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(result.current!.period).toEqual({ year: 2027, month: 0 });
    expect([...result.current!.dates]).toEqual(["2027-01-09", "2027-01-10"]);
    unmount();
  });
});
