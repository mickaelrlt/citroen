import { upsert, type BaseItem, type CollectionKey } from "@/lib/store";

// Clearing a reminder keeps the client record: only the reminder fields are blanked.
export const reminderPatch = (item: Pick<BaseItem, "id">): Partial<BaseItem> => ({
  id: item.id,
  rappelDate: "",
  rappelRaison: "",
  rappelNotified: false,
});

export async function deleteReminder(collection: CollectionKey, item: Pick<BaseItem, "id">) {
  await upsert(collection, reminderPatch(item));
}
