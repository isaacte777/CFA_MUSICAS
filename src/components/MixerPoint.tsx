import { useLayoutEffect, useRef, type ComponentPropsWithoutRef } from "react";
import { controlValue, type PointControl } from "@/lib/dm3-display";

export type Axis = {
  control: PointControl;
  // Distance is a fraction of the surface, positive to the right or up.
  move: (start: number, distance: number) => number;
  step: number;
};
export type PointActions = { locked: boolean; write: (key: string, value: number) => void };
type Props = Omit<ComponentPropsWithoutRef<"button">, "onChange"> &
  PointActions & {
    horizontal?: Axis | undefined;
    vertical?: Axis | undefined;
    diagonal?: boolean;
    surface?: "parent" | "self";
    onGrab?: (() => void) | undefined;
  };
type Drag = {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  horizontal: Axis | undefined;
  vertical: Axis | undefined;
  sent: Map<string, number>;
  last: number;
  moved: boolean;
};

export function MixerPoint({
  horizontal,
  vertical,
  diagonal,
  surface = "self",
  locked,
  write,
  onGrab,
  onClick,
  ...props
}: Props) {
  const drag = useRef<Drag | null>(null);
  const skipClick = useRef(false);
  const lastKey = useRef(-Infinity);
  const editable = !locked && !props.disabled && !!(horizontal || vertical);
  useLayoutEffect(() => {
    drag.current = null;
  }, [editable, horizontal?.control.key, vertical?.control.key]);

  function move(d: Drag, x: number, y: number, final: boolean) {
    if (!editable) return;
    const dx = d.horizontal || diagonal ? x - d.x : 0;
    const dy = d.vertical ? d.y - y : 0;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 4) return;
      d.moved = true;
      skipClick.current = true;
      onGrab?.();
    }
    // Two axes share the bridge's command budget. Flush the final pointer sample on release.
    const now = performance.now();
    if (!final && now - d.last < 100) return;
    d.last = now;
    function send(a: Axis | undefined, distance: number) {
      if (!a) return;
      const { control } = a;
      const next =
        distance === 0 ? control.value : controlValue(control, a.move(control.value, distance));
      if (!Number.isFinite(next) || next === (d.sent.get(control.key) ?? control.value)) return;
      d.sent.set(control.key, next);
      write(control.key, next);
    }
    send(d.horizontal, dx / d.width);
    // Project the drag onto the diagonal so a change of direction cannot jump the threshold.
    send(d.vertical, diagonal ? (dx / d.width + dy / d.height) / 2 : dy / d.height);
  }

  return (
    <button
      {...props}
      type="button"
      data-adjust={
        editable
          ? diagonal || (horizontal && vertical)
            ? "xy"
            : horizontal
              ? "x"
              : "y"
          : undefined
      }
      onPointerDown={(e) => {
        skipClick.current = false;
        if (!editable || e.button !== 0 || e.isPrimary === false || drag.current) return;
        const el = e.currentTarget;
        const rect = (surface === "parent" ? el.parentElement! : el).getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        el.setPointerCapture(e.pointerId);
        drag.current = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          width: rect.width,
          height: rect.height,
          horizontal,
          vertical,
          sent: new Map(),
          last: -Infinity,
          moved: false,
        };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d && d.id === e.pointerId) move(d, e.clientX, e.clientY, false);
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        drag.current = null;
        move(d, e.clientX, e.clientY, true);
      }}
      onLostPointerCapture={(e) => {
        if (drag.current?.id === e.pointerId) drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
        skipClick.current = true;
      }}
      onClick={(e) => {
        if (skipClick.current && e.detail !== 0) {
          e.preventDefault();
          return;
        }
        onClick?.(e);
      }}
      onKeyDown={(e) => {
        if (!editable || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key))
          return;
        e.preventDefault();
        if (e.repeat && performance.now() - lastKey.current < 90) return;
        lastKey.current = performance.now();
        const a =
          (e.key === "ArrowRight" || e.key === "ArrowLeft" ? horizontal : vertical) ??
          horizontal ??
          vertical!;
        const { control } = a;
        const direction = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : -1;
        const value = controlValue(
          control,
          control.value + direction * Math.max(control.delta ?? 0, a.step) * (e.shiftKey ? 5 : 1),
        );
        onGrab?.();
        if (value !== control.value) write(control.key, value);
      }}
    />
  );
}
