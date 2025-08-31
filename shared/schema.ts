import { sql } from 'drizzle-orm';
import {
  index,
  jsonb,
  pgTable,
  timestamp,
  varchar,
  text,
  integer,
  decimal,
  boolean,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table for Replit Auth
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table for Replit Auth
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  role: varchar("role").notNull().default('homeowner'), // 'homeowner', 'agent', 'buyer', 'wholesaler', 'team'
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Properties table
export const properties = pgTable("properties", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  address: text("address").notNull(),
  city: varchar("city").notNull(),
  state: varchar("state").notNull(),
  zipCode: varchar("zip_code").notNull(),
  propertyType: varchar("property_type").notNull(), // 'single_family', 'townhouse', 'condo', 'multi_family', 'vacant_land'
  condition: varchar("condition").notNull(), // 'excellent', 'good', 'fair', 'needs_work', 'major_repairs'
  estimatedValue: decimal("estimated_value", { precision: 12, scale: 2 }),
  desiredPrice: decimal("desired_price", { precision: 12, scale: 2 }),
  timeline: varchar("timeline"), // 'asap', '30days', '90days', 'flexible'
  ownerId: varchar("owner_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Leads table (for CRM)
export const leads = pgTable("leads", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  propertyId: varchar("property_id").references(() => properties.id),
  ownerName: varchar("owner_name").notNull(),
  ownerPhone: varchar("owner_phone"),
  ownerEmail: varchar("owner_email"),
  leadType: varchar("lead_type").notNull(), // 'foreclosure', 'referral', 'back_taxes', 'probate', 'vacant_land', 'tired_landlord', 'homeowner_submission'
  status: varchar("status").notNull().default('new'), // 'new', 'hot', 'contacted', 'qualified', 'under_contract', 'pending', 'closed', 'dead'
  source: varchar("source"), // 'website_form', 'referral', 'skip_trace', 'manual'
  notes: text("notes"),
  assignedAgentId: varchar("assigned_agent_id").references(() => users.id),
  skipTraced: boolean("skip_traced").default(false),
  compsRan: boolean("comps_ran").default(false),
  buyerSourced: boolean("buyer_sourced").default(false),
  buyerMarketing: boolean("buyer_marketing").default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Marketplace listings
export const marketplaceListings = pgTable("marketplace_listings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  propertyId: varchar("property_id").references(() => properties.id),
  sellerId: varchar("seller_id").references(() => users.id).notNull(),
  title: varchar("title").notNull(),
  description: text("description"),
  askingPrice: decimal("asking_price", { precision: 12, scale: 2 }).notNull(),
  isPremium: boolean("is_premium").default(false),
  isActive: boolean("is_active").default(true),
  approvalStatus: varchar("approval_status").notNull().default('pending'), // 'pending', 'approved', 'rejected'
  approvedBy: varchar("approved_by").references(() => users.id),
  approvedAt: timestamp("approved_at"),
  rejectionReason: text("rejection_reason"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Buyer profiles
export const buyerProfiles = pgTable("buyer_profiles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id).notNull(),
  targetAreas: text("target_areas"), // JSON array of zip codes
  priceRange: jsonb("price_range"), // {min: number, max: number}
  propertyTypes: text("property_types"), // JSON array
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Referrals
export const referrals = pgTable("referrals", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  referrerId: varchar("referrer_id").references(() => users.id).notNull(),
  referredUserId: varchar("referred_user_id").references(() => users.id),
  leadId: varchar("lead_id").references(() => leads.id),
  points: integer("points").default(0),
  status: varchar("status").default('pending'), // 'pending', 'completed', 'paid'
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Closing tracker
export const closingTrackers = pgTable("closing_trackers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leadId: varchar("lead_id").references(() => leads.id).notNull(),
  salesAgreement: boolean("sales_agreement").default(false),
  titleCompany: varchar("title_company"),
  escrowStatus: varchar("escrow_status"), // 'not_started', 'in_progress', 'completed'
  closingDate: timestamp("closing_date"),
  lienResolution: boolean("lien_resolution").default(false),
  expectedCommission: decimal("expected_commission", { precision: 12, scale: 2 }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Insert schemas
export const insertUserSchema = createInsertSchema(users).pick({
  email: true,
  firstName: true,
  lastName: true,
  profileImageUrl: true,
  role: true,
});

export const insertPropertySchema = createInsertSchema(properties).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertLeadSchema = createInsertSchema(leads).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertMarketplaceListingSchema = createInsertSchema(marketplaceListings).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertBuyerProfileSchema = createInsertSchema(buyerProfiles).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertReferralSchema = createInsertSchema(referrals).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertClosingTrackerSchema = createInsertSchema(closingTrackers).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Types
export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;
export type MarketplaceListing = typeof marketplaceListings.$inferSelect;
export type InsertProperty = z.infer<typeof insertPropertySchema>;
export type Property = typeof properties.$inferSelect;
export type InsertLead = z.infer<typeof insertLeadSchema>;
export type Lead = typeof leads.$inferSelect;
export type InsertMarketplaceListing = z.infer<typeof insertMarketplaceListingSchema>;
export type MarketplaceListing = typeof marketplaceListings.$inferSelect;
export type InsertBuyerProfile = z.infer<typeof insertBuyerProfileSchema>;
export type BuyerProfile = typeof buyerProfiles.$inferSelect;
export type InsertReferral = z.infer<typeof insertReferralSchema>;
export type Referral = typeof referrals.$inferSelect;
export type InsertClosingTracker = z.infer<typeof insertClosingTrackerSchema>;
export type ClosingTracker = typeof closingTrackers.$inferSelect;
