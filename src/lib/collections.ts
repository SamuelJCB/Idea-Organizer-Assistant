/** The sections under the to-do list. Each has the same three lists, named to suit it. */
export const COLLECTIONS = {
  books: {
    name: "Books",
    thing: "book",
    lists: { now: "Reading now", later: "Want to read", done: "Finished" },
    /** The word before the date an entry moved into each list. */
    stamps: { now: "Started", later: "Added", done: "Finished" },
  },
  piano: {
    name: "Piano",
    thing: "piece",
    lists: { now: "Learning now", later: "Want to learn", done: "Can play" },
    stamps: { now: "Started", later: "Added", done: "Learned" },
  },
  recipes: {
    name: "Recipes",
    thing: "recipe",
    lists: { now: "Making next", later: "Want to try", done: "Tried" },
    stamps: { now: "Since", later: "Added", done: "Tried" },
  },
} as const;

export type CollectionKey = keyof typeof COLLECTIONS;
export type ListKey = "now" | "later" | "done";

export const COLLECTION_KEYS = Object.keys(COLLECTIONS) as CollectionKey[];
export const LIST_KEYS: readonly ListKey[] = ["now", "later", "done"];

export function isCollection(value: unknown): value is CollectionKey {
  return typeof value === "string" && (COLLECTION_KEYS as string[]).includes(value);
}

export function isList(value: unknown): value is ListKey {
  return typeof value === "string" && (LIST_KEYS as readonly string[]).includes(value);
}

export type CollectionItem = {
  id: string;
  user_id: string;
  created_at: string;
  collection: CollectionKey;
  list: ListKey;
  title: string;
  note: string | null;
  /** When it moved into its current list. Missing until the timestamps SQL has been run. */
  list_changed_at?: string;
};
