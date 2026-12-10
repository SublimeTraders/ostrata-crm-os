"use client";

import "@/app/operations.css";

import { Share2, Shield, User, Users, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";

import {
  listLiveViewShareCandidatesAction,
  shareLiveViewAction,
  shareLiveViewWithProfilesAction,
  unshareLiveViewAction,
  unshareLiveViewProfileAction,
} from "@/app/[locale]/dashboard/views/actions";
import { Button } from "@/components/ui/button";
import type {
  LiveViewProfileShare,
  LiveViewShareMember,
  LiveViewShareProfileCandidate,
} from "@/lib/live-views/types";
import { cn } from "@/lib/utils";

type Props = {
  viewId: string;
};

type ShareTab = "people" | "profiles";

type ShareState = {
  members: { userId: string; displayName: string; email: string | null }[];
  sharedUsers: LiveViewShareMember[];
  profiles: LiveViewShareProfileCandidate[];
  sharedProfiles: LiveViewProfileShare[];
};

function MemberCountBadge({ count }: { count: number }) {
  const t = useTranslations("views");
  return (
    <span className="live-view-share-badge">
      {t("shareMemberCount", { count })}
    </span>
  );
}

export function LiveViewShareButton({ viewId }: Props) {
  const t = useTranslations("views");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<ShareTab>("people");
  const [state, setState] = useState<ShareState>({
    members: [],
    sharedUsers: [],
    profiles: [],
    sharedProfiles: [],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const loadShareState = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await listLiveViewShareCandidatesAction(viewId);
    setLoading(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setState({
      members: result.members,
      sharedUsers: result.sharedUsers,
      profiles: result.profiles,
      sharedProfiles: result.sharedProfiles,
    });
  }, [viewId]);

  async function openDialog() {
    setOpen(true);
    setTab("people");
    await loadShareState();
  }

  async function shareWithUser(userId: string) {
    setPendingKey(`user:${userId}`);
    setError(null);
    const result = await shareLiveViewAction(viewId, [userId]);
    setPendingKey(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const member = state.members.find((item) => item.userId === userId);
    setState((prev) => ({
      ...prev,
      members: prev.members.filter((item) => item.userId !== userId),
      sharedUsers: member
        ? [...prev.sharedUsers, { userId, displayName: member.displayName, email: member.email }]
        : prev.sharedUsers,
    }));
  }

  async function removeUserShare(userId: string) {
    setPendingKey(`remove-user:${userId}`);
    setError(null);
    const result = await unshareLiveViewAction(viewId, userId);
    setPendingKey(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const shared = state.sharedUsers.find((item) => item.userId === userId);
    setState((prev) => ({
      ...prev,
      sharedUsers: prev.sharedUsers.filter((item) => item.userId !== userId),
      members: shared
        ? [
            ...prev.members,
            {
              userId,
              displayName: shared.displayName,
              email: shared.email ?? null,
            },
          ].sort((a, b) => a.displayName.localeCompare(b.displayName))
        : prev.members,
    }));
  }

  async function shareWithProfile(profileId: string) {
    setPendingKey(`profile:${profileId}`);
    setError(null);
    const result = await shareLiveViewWithProfilesAction(viewId, [profileId]);
    setPendingKey(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const profile = state.profiles.find((item) => item.id === profileId);
    if (!profile) {
      await loadShareState();
      return;
    }
    setState((prev) => ({
      ...prev,
      profiles: prev.profiles.filter((item) => item.id !== profileId),
      sharedProfiles: [
        ...prev.sharedProfiles,
        {
          permissionProfileId: profile.id,
          profileName: profile.name,
          memberCount: profile.memberCount,
        },
      ],
    }));
  }

  async function removeProfileShare(profileId: string) {
    setPendingKey(`remove-profile:${profileId}`);
    setError(null);
    const result = await unshareLiveViewProfileAction(viewId, profileId);
    setPendingKey(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const shared = state.sharedProfiles.find(
      (item) => item.permissionProfileId === profileId,
    );
    setState((prev) => ({
      ...prev,
      sharedProfiles: prev.sharedProfiles.filter(
        (item) => item.permissionProfileId !== profileId,
      ),
      profiles: shared
        ? [
            ...prev.profiles,
            {
              id: profileId,
              name: shared.profileName,
              description: null,
              memberCount: shared.memberCount ?? 0,
            },
          ].sort((a, b) => a.name.localeCompare(b.name))
        : prev.profiles,
    }));
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => void openDialog()}>
        <Share2 className="size-3.5" />
        {t("share")}
      </Button>

      {open ? (
        <div
          className="live-view-share-overlay"
          role="dialog"
          aria-label={t("shareTitle")}
          aria-modal="true"
          onClick={() => setOpen(false)}
        >
          <div className="live-view-share-dialog" onClick={(event) => event.stopPropagation()}>
            <header className="live-view-share-header">
              <div className="live-view-share-header-icon" aria-hidden="true">
                <Share2 className="size-4" />
              </div>
              <div className="live-view-share-header-copy">
                <h2 className="live-view-share-title">{t("shareTitle")}</h2>
                <p className="live-view-share-subtitle">{t("shareSubtitle")}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="shrink-0 px-2"
                onClick={() => setOpen(false)}
                aria-label={tCommon("close")}
              >
                <X className="size-4" />
              </Button>
            </header>

            <div className="live-view-share-toolbar">
              <div className="live-view-share-tabs" role="tablist" aria-label={t("shareWith")}>
                {(["people", "profiles"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={tab === value}
                    className={cn(
                      "live-view-share-tab",
                      tab === value && "live-view-share-tab--active",
                    )}
                    onClick={() => setTab(value)}
                  >
                    {value === "people" ? (
                      <Users className="live-view-share-tab-icon" aria-hidden="true" />
                    ) : (
                      <Shield className="live-view-share-tab-icon" aria-hidden="true" />
                    )}
                    {value === "people" ? t("sharePeople") : t("shareProfiles")}
                  </button>
                ))}
              </div>
            </div>

            {error ? (
              <p className="live-view-share-alert" role="alert">
                {error}
              </p>
            ) : null}

            <div className="live-view-share-body">
              {loading ? (
                <p className="live-view-share-loading">{tCommon("loading")}</p>
              ) : tab === "people" ? (
                <div className="live-view-share-sections">
                  {state.sharedUsers.length > 0 ? (
                    <section>
                      <h3 className="live-view-share-section-title">{t("shareSharedWith")}</h3>
                      <ul className="live-view-share-list">
                        {state.sharedUsers.map((member) => (
                          <li
                            key={member.userId}
                            className="live-view-share-row live-view-share-row--shared"
                          >
                            <div className="live-view-share-row-icon" aria-hidden="true">
                              <User className="size-3.5" />
                            </div>
                            <div className="live-view-share-row-body">
                              <p className="live-view-share-row-name">{member.displayName}</p>
                              {member.email ? (
                                <p className="live-view-share-row-email">{member.email}</p>
                              ) : null}
                            </div>
                            <div className="live-view-share-row-action">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={pendingKey === `remove-user:${member.userId}`}
                                onClick={() => void removeUserShare(member.userId)}
                              >
                                {t("shareRemove")}
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ) : null}

                  <section>
                    <h3 className="live-view-share-section-title">{t("shareAddPerson")}</h3>
                    {state.members.length === 0 ? (
                      <p className="live-view-share-empty">{t("shareEveryoneHasAccess")}</p>
                    ) : (
                      <ul className="live-view-share-list">
                        {state.members.map((member) => (
                          <li key={member.userId} className="live-view-share-row">
                            <div className="live-view-share-row-icon" aria-hidden="true">
                              <User className="size-3.5" />
                            </div>
                            <div className="live-view-share-row-body">
                              <p className="live-view-share-row-name">{member.displayName}</p>
                              {member.email ? (
                                <p className="live-view-share-row-email">{member.email}</p>
                              ) : null}
                            </div>
                            <div className="live-view-share-row-action">
                              <Button
                                type="button"
                                size="sm"
                                disabled={pendingKey === `user:${member.userId}`}
                                onClick={() => void shareWithUser(member.userId)}
                              >
                                {t("shareAdd")}
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              ) : (
                <div className="live-view-share-sections">
                  {state.sharedProfiles.length > 0 ? (
                    <section>
                      <h3 className="live-view-share-section-title">{t("shareSharedProfiles")}</h3>
                      <ul className="live-view-share-list">
                        {state.sharedProfiles.map((profile) => (
                          <li
                            key={profile.permissionProfileId}
                            className="live-view-share-row live-view-share-row--shared"
                          >
                            <div className="live-view-share-row-icon" aria-hidden="true">
                              <Shield className="size-3.5" />
                            </div>
                            <div className="live-view-share-row-body">
                              <div className="live-view-share-row-title-row">
                                <p className="live-view-share-row-name">{profile.profileName}</p>
                                {profile.memberCount != null ? (
                                  <MemberCountBadge count={profile.memberCount} />
                                ) : null}
                              </div>
                            </div>
                            <div className="live-view-share-row-action">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={
                                  pendingKey === `remove-profile:${profile.permissionProfileId}`
                                }
                                onClick={() =>
                                  void removeProfileShare(profile.permissionProfileId)
                                }
                              >
                                {t("shareRemove")}
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ) : null}

                  <section>
                    <h3 className="live-view-share-section-title">{t("shareAddProfile")}</h3>
                    {state.profiles.length === 0 ? (
                      <p className="live-view-share-empty">{t("shareNoProfiles")}</p>
                    ) : (
                      <ul className="live-view-share-list">
                        {state.profiles.map((profile) => (
                          <li key={profile.id} className="live-view-share-row">
                            <div className="live-view-share-row-icon" aria-hidden="true">
                              <Shield className="size-3.5" />
                            </div>
                            <div className="live-view-share-row-body">
                              <div className="live-view-share-row-title-row">
                                <p className="live-view-share-row-name">{profile.name}</p>
                                <MemberCountBadge count={profile.memberCount} />
                              </div>
                              {profile.description ? (
                                <p className="live-view-share-row-description">
                                  {profile.description}
                                </p>
                              ) : null}
                            </div>
                            <div className="live-view-share-row-action">
                              <Button
                                type="button"
                                size="sm"
                                disabled={pendingKey === `profile:${profile.id}`}
                                onClick={() => void shareWithProfile(profile.id)}
                              >
                                {t("shareAdd")}
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
