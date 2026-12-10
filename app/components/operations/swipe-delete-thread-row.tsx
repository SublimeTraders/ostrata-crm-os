"use client";

import { Trash2 } from "lucide-react";
import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type TouchEvent,
} from "react";

import { useMediaQuery } from "@/lib/hooks/use-media-query";
import { cn } from "@/lib/utils";

const DELETE_ACTION_WIDTH = 56;
const SNAP_OPEN_THRESHOLD = 40;

export type SwipeDeleteThreadRowHandle = {
  close: () => void;
};

type Props = {
  children: ReactNode;
  canDelete: boolean;
  deleteLabel: string;
  onDeleteRequest: () => void;
};

export const SwipeDeleteThreadRow = forwardRef<SwipeDeleteThreadRowHandle, Props>(
  function SwipeDeleteThreadRow(
    { children, canDelete, deleteLabel, onDeleteRequest },
    ref,
  ) {
    const isMobile = useMediaQuery("(max-width: 767px)");
    const [offset, setOffset] = useState(0);
    const startX = useRef(0);
    const startOffset = useRef(0);
    const dragging = useRef(false);

    const snapClosed = useCallback(() => {
      setOffset(0);
    }, []);

    useImperativeHandle(ref, () => ({ close: snapClosed }), [snapClosed]);

    const setOffsetClamped = useCallback((value: number) => {
      const next = Math.min(0, Math.max(-DELETE_ACTION_WIDTH, value));
      setOffset(next);
    }, []);

    const handleTouchStart = (event: TouchEvent) => {
      if (!isMobile || !canDelete) return;
      startX.current = event.touches[0]?.clientX ?? 0;
      startOffset.current = offset;
      dragging.current = true;
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (!dragging.current || !isMobile || !canDelete) return;
      const currentX = event.touches[0]?.clientX ?? startX.current;
      const delta = currentX - startX.current;
      setOffsetClamped(startOffset.current + delta);
    };

    const handleTouchEnd = () => {
      if (!dragging.current) return;
      dragging.current = false;
      setOffset((current) => {
        if (current <= -SNAP_OPEN_THRESHOLD) {
          return canDelete ? -DELETE_ACTION_WIDTH : 0;
        }
        return 0;
      });
    };

    const handleDeleteClick = () => {
      snapClosed();
      onDeleteRequest();
    };

    if (!isMobile || !canDelete) {
      return <div className="operations-thread-swipe-fallback">{children}</div>;
    }

    return (
      <div
        className={cn(
          "operations-thread-swipe",
          offset < 0 && "operations-thread-swipe--open",
        )}
      >
        <button
          type="button"
          className="operations-thread-swipe-delete"
          disabled={!canDelete}
          aria-label={deleteLabel}
          tabIndex={offset < -SNAP_OPEN_THRESHOLD / 2 ? 0 : -1}
          onClick={handleDeleteClick}
        >
          <Trash2 className="size-5" strokeWidth={1.75} aria-hidden />
        </button>

        <div
          className="operations-thread-swipe-panel"
          style={{ transform: `translateX(${offset}px)` }}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
        >
          {children}
        </div>
      </div>
    );
  },
);
