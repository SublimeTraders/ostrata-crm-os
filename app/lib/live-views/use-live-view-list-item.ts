"use client";

import { useCallback, useState } from "react";

import { togglePinLiveViewAction } from "@/app/[locale]/dashboard/views/actions";
import { useRouter } from "@/i18n/navigation";
import type { LiveViewListItemDisplay } from "@/lib/live-views/types";

export function useLiveViewListItem(item: LiveViewListItemDisplay) {
  const router = useRouter();
  const [isPinned, setIsPinned] = useState(item.isPinned);
  const [title, setTitle] = useState(item.title);
  const [description, setDescription] = useState(item.description);
  const [previewUrl, setPreviewUrl] = useState(item.previewUrl);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [recaptureToken, setRecaptureToken] = useState(0);
  const [pinPending, setPinPending] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const itemSyncKey = `${item.isPinned}\0${item.title}\0${item.description}\0${item.previewUrl ?? ""}\0${item.htmlVersion}`;
  const [prevItemSyncKey, setPrevItemSyncKey] = useState(itemSyncKey);
  if (itemSyncKey !== prevItemSyncKey) {
    setPrevItemSyncKey(itemSyncKey);
    if (isPinned !== item.isPinned) setIsPinned(item.isPinned);
    if (title !== item.title) setTitle(item.title);
    if (description !== item.description) setDescription(item.description);
    if (previewUrl !== item.previewUrl) setPreviewUrl(item.previewUrl);
    if (previewFailed) setPreviewFailed(false);
  }

  const handlePreviewSaved = useCallback((url: string) => {
    setPreviewFailed(false);
    setPreviewUrl(url);
  }, []);

  const handlePreviewStale = useCallback(() => {
    setPreviewFailed(false);
    setPreviewUrl(null);
  }, []);

  const handlePreviewFailed = useCallback(() => {
    setPreviewFailed(true);
    setPreviewUrl(null);
  }, []);

  const handlePreviewImageError = useCallback(() => {
    setPreviewFailed(false);
    setPreviewUrl(null);
    setRecaptureToken((token) => token + 1);
  }, []);

  const href = { pathname: "/dashboard/views/[id]" as const, params: { id: item.id } };

  async function handleTogglePin() {
    const nextPinned = !isPinned;
    setPinPending(true);
    const result = await togglePinLiveViewAction(item.id, nextPinned);
    setPinPending(false);
    if (result.ok) {
      setIsPinned(result.pinned);
      router.refresh();
    }
  }

  function handleEdit() {
    if (item.isOwner) {
      setEditOpen(true);
      return;
    }
    router.push(href);
  }

  return {
    isPinned,
    title,
    description,
    previewUrl,
    previewFailed,
    recaptureToken,
    pinPending,
    editOpen,
    setEditOpen,
    setTitle,
    setDescription,
    href,
    handlePreviewSaved,
    handlePreviewStale,
    handlePreviewFailed,
    handlePreviewImageError,
    handleTogglePin,
    handleEdit,
    router,
  };
}
