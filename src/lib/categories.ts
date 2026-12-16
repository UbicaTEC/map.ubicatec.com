import categories from "../../prisma/categories.json";

export const EVENT_CATEGORIES = categories;

export const CATEGORY_IDS = categories.map((c) => c.id) as [
  string,
  ...string[],
];
