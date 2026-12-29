"use client";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { Button, EmptyState } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { WIDGETS, widgetTitle, type LayoutWidget, type PresetId, type WidgetSize, type WidgetType } from "@/lib/dashboard/widgets";
import { AddWidgetDialog, ConfigDialog, PresetsDialog } from "./dialogs";
import type { WidgetData } from "./widget-data";
import { WidgetBody } from "./widgets";

const SPAN: Record<WidgetSize, string> = {
  small: "col-span-1 lg:col-span-3",
  medium: "col-span-2 lg:col-span-6",
  large: "col-span-2 lg:col-span-9",
  full: "col-span-2 lg:col-span-12",
};
const SIZE_ORDER: WidgetSize[] = ["small", "medium", "large", "full"];

export function DashboardClient({ layout, widgetsData, showCalories }: { layout: { preset: string | null; widgets: LayoutWidget[] }; widgetsData: Record<string, WidgetData>; showCalories: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [items, setItems] = useState(layout.widgets);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [adding, setAdding] = useState(false);
  const [presets, setPresets] = useState(false);
  const [configuring, setConfiguring] = useState<string | null>(null);
  const nextId = useRef(0);
  const busy = saving || refreshing;

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  /** Data is stale (or absent) until a new or reconfigured widget is saved. */
  const dataFor = (w: LayoutWidget) => {
    const saved = layout.widgets.find((s) => s.id === w.id);
    return saved && JSON.stringify(saved.config) === JSON.stringify(w.config) ? widgetsData[w.id] : undefined;
  };

  const move = (from: number, to: number) => {
    if (to >= 0 && to < items.length) setItems((list) => arrayMove(list, from, to));
  };
  const patch = (id: string, p: Partial<LayoutWidget>) => setItems((list) => list.map((w) => (w.id === id ? { ...w, ...p } : w)));

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    move(
      items.findIndex((w) => w.id === active.id),
      items.findIndex((w) => w.id === over.id),
    );
  }

  function cycleSize(w: LayoutWidget) {
    const sizes = SIZE_ORDER.filter((s) => WIDGETS[w.type].allowedSizes.includes(s));
    patch(w.id, { size: sizes[(sizes.indexOf(w.size) + 1) % sizes.length] });
  }

  function add(type: WidgetType) {
    const def = WIDGETS[type];
    nextId.current += 1;
    setItems((list) => [...list, { id: `new-${nextId.current}`, type, position: list.length, size: def.defaultSize, config: { ...def.defaultConfig }, hidden: false }]);
    setAdding(false);
    toast(`Added ${def.name}. Save to load it.`);
  }

  async function persist(request: () => Promise<unknown>, message: string) {
    setSaving(true);
    try {
      await request();
      toast(message, { tone: "success" });
      // New widget ids come back from the server, which remounts this component.
      startRefresh(() => router.refresh());
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save the dashboard.", { tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  const save = () =>
    persist(
      () => api("/api/dashboard", { method: "PUT", json: { widgets: items.map((w, i) => ({ type: w.type, position: i, size: w.size, config: w.config, hidden: w.hidden })) } }),
      "Dashboard saved",
    );
  const applyPreset = (preset: PresetId) => {
    setPresets(false);
    return persist(() => api("/api/dashboard/preset", { method: "POST", json: { preset } }), "Preset applied");
  };

  const shown = editing ? items : items.filter((w) => !w.hidden);
  const config = items.find((w) => w.id === configuring);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
        {editing ? (
          <>
            <Button onClick={() => setAdding(true)} disabled={busy} data-testid="dashboard-add-widget">
              Add widget
            </Button>
            <Button onClick={() => setPresets(true)} disabled={busy}>
              Presets / reset
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setItems(layout.widgets);
                setEditing(false);
              }}
            >
              Cancel
            </Button>
            <Button variant="primary" onClick={save} disabled={busy} data-testid="dashboard-save">
              {busy ? "Saving…" : "Save"}
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={() => setEditing(true)} data-testid="dashboard-customize">
            Customize
          </Button>
        )}
      </div>

      {shown.length === 0 && <EmptyState title="Nothing on this page yet">Use Customize to add widgets.</EmptyState>}

      <DndContext id="dashboard" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={shown.map((w) => w.id)} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-2 items-start gap-3 lg:grid-cols-12">
            {shown.map((w, i) => {
              const title = widgetTitle(w);
              const data = dataFor(w);
              return (
                <SortableWidget
                  key={w.id}
                  widget={w}
                  editing={editing}
                  title={title}
                  controls={
                    <>
                      <button type="button" className="btn px-2!" aria-label={`Move ${title} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                        ▲
                      </button>
                      <button type="button" className="btn px-2!" aria-label={`Move ${title} down`} disabled={i === shown.length - 1} onClick={() => move(i, i + 1)}>
                        ▼
                      </button>
                      <button type="button" className="btn px-2!" aria-label={`Change size of ${title}, now ${w.size}`} onClick={() => cycleSize(w)}>
                        {w.size}
                      </button>
                      <button type="button" className="btn px-2!" onClick={() => patch(w.id, { hidden: !w.hidden })}>
                        {w.hidden ? "Show" : "Hide"}
                      </button>
                      {WIDGETS[w.type].configFields.length > 0 && (
                        <button type="button" className="btn px-2!" onClick={() => setConfiguring(w.id)}>
                          Settings
                        </button>
                      )}
                      <button type="button" className="btn btn-danger px-2!" onClick={() => setItems((list) => list.filter((x) => x.id !== w.id))}>
                        Remove
                      </button>
                    </>
                  }
                >
                  {data ? <WidgetBody data={data} /> : <p className="font-sans text-sm text-ink-3">Save the dashboard to load this widget.</p>}
                </SortableWidget>
              );
            })}
          </div>
        </SortableContext>
      </DndContext>

      <AddWidgetDialog open={adding} present={new Set(items.map((w) => w.type))} onAdd={add} onClose={() => setAdding(false)} />
      <PresetsDialog open={presets} current={layout.preset} busy={busy} onPick={applyPreset} onClose={() => setPresets(false)} />
      {config && (
        <ConfigDialog
          type={config.type}
          config={config.config}
          showCalories={showCalories}
          onClose={() => setConfiguring(null)}
          onApply={(c) => {
            patch(config.id, { config: c });
            setConfiguring(null);
          }}
        />
      )}
    </div>
  );
}

function SortableWidget({ widget, editing, title, controls, children }: { widget: LayoutWidget; editing: boolean; title: string; controls: ReactNode; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: widget.id, disabled: !editing });
  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`sheet min-w-0 p-3 sm:p-4 ${SPAN[widget.size]} ${isDragging ? "relative z-10 opacity-80" : ""} ${editing ? "border-dashed" : ""}`}
      data-testid={`widget-${widget.type}`}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <h2 className="font-hand text-2xl font-semibold leading-tight">
          <span className="heading-rule">{title}</span>
          {widget.hidden && <span className="ml-2 font-sans text-xs text-ink-3">hidden</span>}
        </h2>
        {editing && (
          <button type="button" ref={setActivatorNodeRef} className="btn shrink-0 cursor-grab touch-none px-2!" aria-label={`Drag to reorder ${title}`} {...attributes} {...listeners}>
            ⠿
          </button>
        )}
      </div>
      {editing && <div className="mb-3 flex flex-wrap gap-1">{controls}</div>}
      <div className={widget.hidden ? "opacity-50" : ""}>{children}</div>
    </section>
  );
}
