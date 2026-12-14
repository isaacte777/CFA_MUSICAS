import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { serviceWeekend, useServiceWeekend, weekendDateForYear } from "@/hooks/use-service-weekend";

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
