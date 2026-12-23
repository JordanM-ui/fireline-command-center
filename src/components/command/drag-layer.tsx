import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DragStart {
  /** Position (in the panel list) of the panel being moved. */
  index: number;
  x: number;
  y: number;
}

interface Box { left: number; top: number; width: number; height: number }

interface Props {
  start: DragStart;
  /** Names of the panels on screen, in order. */
  titles: string[];
  /** Called once when the panel is dropped (to = new position) or the move is cancelled (to = null). */
  onDone: (to: number | null) => void;
}

/**
 * Drag and drop for panels. While a panel is held, the real panels are hidden and simple cards
 * stand in for them: the held card follows the pointer and the others slide to where they will
 * end up. Using plain cards keeps the sites underneath from reloading while things move.
 */
export function DragLayer({ start, titles, onDone }: Props) {
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [point, setPoint] = useState({ x: start.x, y: start.y });
  const [over, setOver] = useState(start.index);
  const [lifted, setLifted] = useState(false);
  const overRef = useRef(start.index);
  const boxesRef = useRef<Box[]>([]);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  // Measure where each panel is right now; every panel wrapper carries data-pane-slot.
  useLayoutEffect(() => {
    const found: Box[] = [];
    document.querySelectorAll<HTMLElement>("[data-pane-slot]").forEach((el) => {
      const r = el.getBoundingClientRect();
      found[Number(el.dataset["paneSlot"])] = { left: r.left, top: r.top, width: r.width, height: r.height };
    });
    boxesRef.current = found;
    setBoxes(found);
    const frame = requestAnimationFrame(() => setLifted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      setPoint({ x: e.clientX, y: e.clientY });
      const hit = boxesRef.current.findIndex((b) => b && e.clientX >= b.left && e.clientX <= b.left + b.width && e.clientY >= b.top && e.clientY <= b.top + b.height);
      if (hit >= 0 && hit !== overRef.current) { overRef.current = hit; setOver(hit); }
    };
    const drop = () => doneRef.current(overRef.current);
    const cancel = () => doneRef.current(null);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") cancel(); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
    };
  }, []);

  const origin = boxes[start.index];
  if (!origin) return <div className="fixed inset-0 z-[60] cursor-grabbing" />;
  // The held card takes the size of the space it is over; its top-left (where the six dots are) stays under the pointer.
  // Where each panel would sit if the held one were dropped now.
  const order = boxes.map((_, i) => i).filter((i) => i !== start.index);
  order.splice(over, 0, start.index);

  return (
    <div className="fixed inset-0 z-[60] cursor-grabbing select-none" data-testid="drag-layer">
      {boxes[over] && <div className="absolute rounded-md border-2 border-dashed border-primary/70 bg-primary/5 transition-all duration-200 motion-reduce:transition-none" style={boxes[over]} />}
      {order.map((paneIndex, slot) => {
        const box = boxes[slot];
        if (!box || paneIndex === start.index) return null;
        return (
          <div key={paneIndex} data-testid="drag-card" className="absolute flex flex-col overflow-hidden rounded-md border border-border bg-card transition-all duration-200 ease-out motion-reduce:transition-none" style={box}>
            <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-muted/60 px-2 text-sm font-semibold"><GripVertical className="h-5 w-5 text-muted-foreground" /><span className="truncate">{titles[paneIndex]}</span></div>
            <div className="flex flex-1 items-center justify-center p-3 text-center text-base text-muted-foreground">{titles[paneIndex]}</div>
          </div>
        );
      })}
      <div
        data-testid="drag-held"
        className={cn("absolute flex flex-col overflow-hidden rounded-md border-2 border-primary bg-card shadow-2xl shadow-black/60 transition-[transform,width,height] duration-200 ease-out motion-reduce:transition-none", lifted ? "scale-[1.03]" : "scale-100")}
        style={{ left: origin.left + point.x - start.x, top: origin.top + point.y - start.y, width: (boxes[over] ?? origin).width, height: (boxes[over] ?? origin).height }}
      >
        <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-primary/15 px-2 text-sm font-semibold text-primary"><GripVertical className="h-5 w-5" /><span className="truncate">{titles[start.index]}</span></div>
        <div className="flex flex-1 items-center justify-center p-3 text-center text-base text-muted-foreground">Let go to drop it here</div>
      </div>
    </div>
  );
}
