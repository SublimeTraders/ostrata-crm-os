import type { AppLocale } from "@/i18n/config";
import { formatRecordConfirmedMessage } from "@/lib/ai/pilot-ui-messages";
import { formatObjectSingular } from "@/lib/operations/format-object-label";
import type { PilotMessage, PilotRecordCard } from "@/lib/operations/types";

function patchRecordsInMeta(
  meta: NonNullable<PilotMessage["meta"]>,
  updated: PilotRecordCard,
): PilotMessage["meta"] {
  if (meta.type !== "record_list" && meta.type !== "record_created") {
    return meta;
  }

  if (meta.type === "record_list") {
    return {
      ...meta,
      records: meta.records.map((record) => {
        if (record.id !== updated.id) return record;
        return {
          ...record,
          ...updated,
          schemaId: record.schemaId,
          schemaName: record.schemaName,
        };
      }),
    };
  }

  const records = meta.records.map((record) =>
    record.id === updated.id ? { ...record, ...updated } : record,
  );
  return {
    ...meta,
    records,
    reviewFinalized: meta.reviewFinalized === true ? true : meta.reviewFinalized,
  };
}

/** Marks a newly created record as confirmed after the user clicks Confirm. */
export function patchRecordCreateReviewConfirmed(
  messages: PilotMessage[],
  messageId: string,
  updated: PilotRecordCard,
  locale: AppLocale = "en",
): PilotMessage[] {
  return messages.map((message) => {
    if (message.id !== messageId || message.meta?.type !== "record_created") {
      return message;
    }

    const records = message.meta.records.map((record) =>
      record.id === updated.id ? { ...record, ...updated } : record,
    );

    const singular = formatObjectSingular(message.meta.schemaName, locale);

    return {
      ...message,
      content: formatRecordConfirmedMessage(locale, singular, updated.name),
      meta: {
        ...message.meta,
        records,
        reviewFinalized: true,
        reviewDiscarded: false,
      },
    };
  });
}

/** Marks a create-review card as cancelled after the user discards the draft record. */
export function patchRecordCreateReviewDiscarded(
  messages: PilotMessage[],
  messageId: string,
): PilotMessage[] {
  return messages.map((message) => {
    if (message.id !== messageId || message.meta?.type !== "record_created") {
      return message;
    }

    return {
      ...message,
      meta: {
        ...message.meta,
        reviewDiscarded: true,
        reviewFinalized: false,
      },
    };
  });
}

/** Persist an inline-edited record into the thread message that rendered it. */
export function patchRecordInThreadMessages(
  messages: PilotMessage[],
  messageId: string,
  updated: PilotRecordCard,
): PilotMessage[] {
  return messages.map((message) => {
    if (message.id !== messageId) {
      return message;
    }

    if (!message.meta) {
      return message;
    }

    return {
      ...message,
      meta: patchRecordsInMeta(message.meta, updated),
    };
  });
}

function removeRecordFromMeta(
  meta: NonNullable<PilotMessage["meta"]>,
  recordId: string,
): NonNullable<PilotMessage["meta"]> | null {
  if (meta.type === "record_list") {
    const records = meta.records.filter((record) => record.id !== recordId);
    if (records.length === 0) {
      return null;
    }
    return {
      ...meta,
      records,
      totalCount: records.length,
      hasMore: false,
    };
  }

  if (meta.type === "record_created") {
    const records = meta.records.filter((record) => record.id !== recordId);
    if (records.length === 0) {
      return null;
    }
    return { ...meta, records };
  }

  return meta;
}

/** Update every in-thread copy of a record (list or create-review cards). */
export function patchRecordByIdInThreadMessages(
  messages: PilotMessage[],
  recordId: string,
  updater: (record: PilotRecordCard) => PilotRecordCard,
): PilotMessage[] {
  return messages.map((message) => {
    if (!message.meta) {
      return message;
    }

    if (message.meta.type === "record_list") {
      let changed = false;
      const records = message.meta.records.map((record) => {
        if (record.id !== recordId) {
          return record;
        }
        changed = true;
        return {
          ...updater(record),
          schemaId: record.schemaId,
          schemaName: record.schemaName,
        };
      });
      if (!changed) {
        return message;
      }
      return { ...message, meta: { ...message.meta, records } };
    }

    if (message.meta.type === "record_created") {
      let changed = false;
      const records = message.meta.records.map((record) => {
        if (record.id !== recordId) {
          return record;
        }
        changed = true;
        return updater(record);
      });
      if (!changed) {
        return message;
      }
      return { ...message, meta: { ...message.meta, records } };
    }

    return message;
  });
}

/** Remove a deleted record from the thread message that rendered it. */
export function removeRecordFromThreadMessages(
  messages: PilotMessage[],
  messageId: string,
  recordId: string,
): PilotMessage[] {
  return messages.map((message) => {
    if (message.id !== messageId) {
      return message;
    }

    if (!message.meta) {
      return message;
    }

    const meta = removeRecordFromMeta(message.meta, recordId);
    if (!meta) {
      return { ...message, meta: undefined };
    }

    return { ...message, meta };
  });
}
