import type {
  PilotChatThread,
  PilotMessage,
  PilotThreadParticipant,
} from "@/lib/operations/types";

export function firstNameFromDisplayName(displayName: string): string {
  const trimmed = displayName.trim();
  if (!trimmed) {
    return "Member";
  }
  return trimmed.split(/\s+/)[0] ?? "Member";
}

export function firstNameFromMemberFields(input: {
  first_name?: string | null;
  last_name?: string | null;
  username?: string | null;
}): string {
  if (input.first_name?.trim()) {
    return input.first_name.trim();
  }
  if (input.username?.trim()) {
    return input.username.trim();
  }
  const full = [input.first_name, input.last_name].filter(Boolean).join(" ").trim();
  if (full) {
    return firstNameFromDisplayName(full);
  }
  return "Member";
}

export function isSharedPilotThread(
  thread: Pick<PilotChatThread, "sharedWith" | "sharedWithCount">,
): boolean {
  return (thread.sharedWith?.length ?? 0) > 0 || (thread.sharedWithCount ?? 0) > 0;
}

/** User messages in a personal thread are always from the owner. */
export function normalizeThreadUserMessages(
  messages: PilotMessage[],
  ownerUserId: string | undefined,
  sharedThread: boolean,
): PilotMessage[] {
  if (sharedThread || !ownerUserId) {
    return messages;
  }

  return messages.map((message) => {
    if (message.role !== "user" || message.authorUserId) {
      return message;
    }
    return { ...message, authorUserId: ownerUserId };
  });
}

export function mergeMessagesPreservingAuthors(
  localMessages: PilotMessage[],
  serverMessages: PilotMessage[],
): PilotMessage[] {
  const localById = new Map(localMessages.map((message) => [message.id, message]));

  return serverMessages.map((serverMessage) => {
    const localMessage = localById.get(serverMessage.id);
    if (!localMessage) {
      return serverMessage;
    }

    if (
      localMessage.role === "assistant" &&
      localMessage.meta?.type === "record_created" &&
      serverMessage.meta?.type === "record_created" &&
      localMessage.meta.reviewFinalized &&
      !serverMessage.meta.reviewFinalized
    ) {
      return localMessage;
    }

    if (serverMessage.role !== "user") {
      return serverMessage;
    }

    return {
      ...serverMessage,
      authorUserId: serverMessage.authorUserId ?? localMessage.authorUserId,
      authorFirstName: serverMessage.authorFirstName ?? localMessage.authorFirstName,
    };
  });
}

export function createUserPilotMessage(
  content: string,
  author: { userId: string; firstName: string },
): PilotMessage {
  return {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    role: "user",
    content,
    createdAt: Date.now(),
    authorUserId: author.userId,
    authorFirstName: author.firstName,
  };
}

export function participantsToFirstNameMap(
  participants: PilotThreadParticipant[],
  currentUserId: string,
  currentUserFirstName: string,
): Map<string, string> {
  const map = new Map<string, string>();
  map.set(currentUserId, currentUserFirstName);

  for (const participant of participants) {
    map.set(participant.userId, participant.firstName);
  }

  return map;
}

export function participantsToAvatarMap(
  participants: PilotThreadParticipant[],
  currentUserId: string,
  currentUserAvatarUrl?: string | null,
): Map<string, string | null> {
  const map = new Map<string, string | null>();
  map.set(currentUserId, currentUserAvatarUrl ?? null);

  for (const participant of participants) {
    map.set(participant.userId, participant.avatarUrl ?? null);
  }

  return map;
}

export function buildThreadParticipantFirstNames(
  thread: Pick<PilotChatThread, "participants" | "ownerUserId" | "ownerDisplayName" | "sharedWith">,
  currentUserId: string,
  currentUserFirstName: string,
): Map<string, string> {
  if (thread.participants?.length) {
    return participantsToFirstNameMap(
      thread.participants,
      currentUserId,
      currentUserFirstName,
    );
  }

  const map = new Map<string, string>();
  map.set(currentUserId, currentUserFirstName);

  if (thread.ownerUserId) {
    map.set(
      thread.ownerUserId,
      firstNameFromDisplayName(thread.ownerDisplayName ?? "User"),
    );
  }

  for (const member of thread.sharedWith ?? []) {
    map.set(member.userId, firstNameFromDisplayName(member.displayName));
  }

  return map;
}

export function buildThreadParticipantAvatarUrls(
  thread: Pick<PilotChatThread, "participants" | "ownerUserId" | "sharedWith">,
  currentUserId: string,
  currentUserAvatarUrl?: string | null,
): Map<string, string | null> {
  if (thread.participants?.length) {
    return participantsToAvatarMap(
      thread.participants,
      currentUserId,
      currentUserAvatarUrl,
    );
  }

  const map = new Map<string, string | null>();
  map.set(currentUserId, currentUserAvatarUrl ?? null);
  return map;
}

export function enrichUserMessagesWithAuthors(
  messages: PilotMessage[],
  participantFirstNames: Map<string, string>,
): PilotMessage[] {
  return messages.map((message) => {
    if (message.role !== "user" || !message.authorUserId) {
      return message;
    }

    if (message.authorFirstName?.trim()) {
      return message;
    }

    const firstName = participantFirstNames.get(message.authorUserId);
    if (!firstName) {
      return message;
    }

    return { ...message, authorFirstName: firstName };
  });
}

export function resolveUserMessageAuthorId(
  message: PilotMessage,
  context: {
    currentUserId: string;
    ownerUserId?: string;
    isSharedThread: boolean;
  },
): string | null {
  if (message.role !== "user") {
    return null;
  }

  if (message.authorUserId) {
    return message.authorUserId;
  }

  if (!context.isSharedThread && context.ownerUserId) {
    return context.ownerUserId;
  }

  return null;
}

export function resolveUserMessageLabel(
  message: PilotMessage,
  context: {
    currentUserId: string;
    ownerUserId?: string;
    isSharedThread: boolean;
  },
  participantFirstNames: Map<string, string>,
): string {
  const authorId = resolveUserMessageAuthorId(message, context);
  if (!authorId) {
    return "Member";
  }

  if (authorId === context.currentUserId) {
    return "You";
  }

  return (
    message.authorFirstName?.trim() ||
    participantFirstNames.get(authorId) ||
    "Member"
  );
}

export function prepareThreadMessagesForDisplay(
  thread: PilotChatThread,
  currentUserId: string,
  currentUserFirstName: string,
): PilotMessage[] {
  const shared = isSharedPilotThread(thread);
  const normalized = normalizeThreadUserMessages(
    thread.messages,
    thread.ownerUserId,
    shared,
  );
  const participantFirstNames = buildThreadParticipantFirstNames(
    thread,
    currentUserId,
    currentUserFirstName,
  );
  return enrichUserMessagesWithAuthors(normalized, participantFirstNames);
}
