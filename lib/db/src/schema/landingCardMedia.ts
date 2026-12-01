import { pgTable, text, integer, timestamp, index } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const landingCardMediaTable = pgTable("landing_card_media", {
  cardKey: text("card_key").primaryKey(),
  imageUrl: text("image_url"),
  linkUrl: text("link_url"),
  updatedBy: integer("updated_by").references(() => usersTable.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("landing_card_media_updated_at_idx").on(table.updatedAt),
]);

export type LandingCardMedia = typeof landingCardMediaTable.$inferSelect;
