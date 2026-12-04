import type { ReactNode } from 'react';
import {
  DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { IconButton, cx } from './ui';

export type SortableControls = {
  handle: ReactNode;
  arrows: ReactNode;
  index: number;
  dragging: boolean;
};

type Props<T extends { id: string }> = {
  items: T[];
  onReorder: (ids: string[]) => void;
  renderItem: (item: T, controls: SortableControls) => ReactNode;
  layout?: 'list' | 'grid';
  className?: string;
  label: (item: T) => string;
};

/**
 * Drag-to-reorder list (pointer, touch and keyboard) with ▲/▼ buttons as an accessible fallback.
 * Calls `onReorder` with the new id order; the caller persists it (optimistically).
 */
export function SortableList<T extends { id: string }>({ items, onReorder, renderItem, layout = 'list', className, label }: Props<T>) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = items.map((i) => i.id);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onReorder(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= ids.length) return;
    onReorder(arrayMove(ids, from, to));
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{
        screenReaderInstructions: { draggable: 'Press space to pick up, use arrow keys to move, space again to drop.' },
      }}
    >
      <SortableContext items={ids} strategy={layout === 'grid' ? rectSortingStrategy : verticalListSortingStrategy}>
        <ul className={cx(layout === 'grid' ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4' : 'flex flex-col gap-2', className)}>
          {items.map((item, index) => (
            <SortableRow key={item.id} id={item.id}>
              {(handleProps, dragging) =>
                renderItem(item, {
                  index,
                  dragging,
                  handle: (
                    <button
                      type="button"
                      {...handleProps}
                      aria-label={`Drag to reorder ${label(item)}`}
                      className="inline-flex size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-xl text-ink-soft hover:bg-ink/5 active:cursor-grabbing"
                    >
                      <i className="fa-solid fa-grip-vertical" aria-hidden="true" />
                    </button>
                  ),
                  arrows: (
                    <span className="inline-flex">
                      <IconButton label={`Move ${label(item)} up`} icon="fa-solid fa-chevron-up" disabled={index === 0} onClick={() => move(index, index - 1)} />
                      <IconButton label={`Move ${label(item)} down`} icon="fa-solid fa-chevron-down" disabled={index === items.length - 1} onClick={() => move(index, index + 1)} />
                    </span>
                  ),
                })
              }
            </SortableRow>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function SortableRow({ id, children }: { id: string; children: (handleProps: Record<string, unknown>, dragging: boolean) => ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}
      className={cx('relative', isDragging && 'opacity-80 shadow-lg')}
    >
      {children({ ...attributes, ...listeners, ref: setActivatorNodeRef }, isDragging)}
    </li>
  );
}
