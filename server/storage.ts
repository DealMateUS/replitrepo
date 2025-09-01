import {
  users,
  properties,
  leads,
  marketplaceListings,
  buyerProfiles,
  referrals,
  closingTrackers,
  type User,
  type UpsertUser,
  type InsertProperty,
  type Property,
  type InsertLead,
  type Lead,
  type InsertMarketplaceListing,
  type MarketplaceListing,
  type InsertBuyerProfile,
  type BuyerProfile,
  type InsertReferral,
  type Referral,
  type InsertClosingTracker,
  type ClosingTracker,
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc, count, sql } from "drizzle-orm";

export interface IStorage {
  // User operations
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  // Property operations
  createProperty(property: InsertProperty): Promise<Property>;
  getProperty(id: string): Promise<Property | undefined>;
  getUserProperties(userId: string): Promise<Property[]>;
  
  // Lead operations
  createLead(lead: InsertLead): Promise<Lead>;
  getLeads(filters?: { assignedAgentId?: string; status?: string }): Promise<Lead[]>;
  getLead(id: string): Promise<Lead | undefined>;
  updateLead(id: string, updates: Partial<InsertLead>): Promise<Lead | undefined>;
  getLeadStats(agentId?: string): Promise<{
    total: number;
    hot: number;
    underContract: number;
    thisMonthVolume: string;
  }>;
  
  // Marketplace operations
  createMarketplaceListing(listing: InsertMarketplaceListing): Promise<MarketplaceListing>;
  getMarketplaceListings(status?: string): Promise<MarketplaceListing[]>;
  getMarketplaceListing(id: string): Promise<MarketplaceListing | undefined>;
  approveMarketplaceListing(id: string, approvedBy: string): Promise<void>;
  rejectMarketplaceListing(id: string, rejectedBy: string, reason: string): Promise<void>;
  getMarketplaceAnalytics(): Promise<{
    totalListings: number;
    pendingApproval: number;
    approvedThisMonth: number;
    rejectedThisMonth: number;
    totalRevenue: string;
    averagePrice: string;
  }>;
  
  // Buyer profile operations
  createBuyerProfile(profile: InsertBuyerProfile): Promise<BuyerProfile>;
  getBuyerProfile(userId: string): Promise<BuyerProfile | undefined>;
  
  // Referral operations
  createReferral(referral: InsertReferral): Promise<Referral>;
  getUserReferrals(userId: string): Promise<Referral[]>;
  
  // Closing tracker operations
  createClosingTracker(tracker: InsertClosingTracker): Promise<ClosingTracker>;
  getClosingTracker(leadId: string): Promise<ClosingTracker | undefined>;
  updateClosingTracker(leadId: string, updates: Partial<InsertClosingTracker>): Promise<ClosingTracker | undefined>;
  
  // Import operations
  batchImportLeads(leadsData: Array<{
    firstName: string;
    lastName: string;
    address: string;
    city: string;
    state: string;
    zipCode: string;
    liens?: string;
    attorney?: string;
    notes?: string;
  }>, importedBy: string): Promise<{ created: number; errors: Array<{ index: number; error: string }> }>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  async createProperty(property: InsertProperty): Promise<Property> {
    const [newProperty] = await db
      .insert(properties)
      .values(property)
      .returning();
    return newProperty;
  }

  async getProperty(id: string): Promise<Property | undefined> {
    const [property] = await db.select().from(properties).where(eq(properties.id, id));
    return property;
  }

  async getUserProperties(userId: string): Promise<Property[]> {
    return await db.select().from(properties).where(eq(properties.ownerId, userId));
  }

  async createLead(lead: InsertLead): Promise<Lead> {
    const [newLead] = await db
      .insert(leads)
      .values(lead)
      .returning();
    return newLead;
  }

  async getLeads(filters?: { assignedAgentId?: string; status?: string }): Promise<Lead[]> {
    let conditions = [];
    
    if (filters?.assignedAgentId) {
      conditions.push(eq(leads.assignedAgentId, filters.assignedAgentId));
    }
    
    if (filters?.status) {
      conditions.push(eq(leads.status, filters.status));
    }
    
    const query = conditions.length > 0 
      ? db.select().from(leads).where(and(...conditions))
      : db.select().from(leads);
    
    return await query.orderBy(desc(leads.createdAt));
  }

  async getLead(id: string): Promise<Lead | undefined> {
    const [lead] = await db.select().from(leads).where(eq(leads.id, id));
    return lead;
  }

  async updateLead(id: string, updates: Partial<InsertLead>): Promise<Lead | undefined> {
    const [updatedLead] = await db
      .update(leads)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(leads.id, id))
      .returning();
    return updatedLead;
  }

  async getLeadStats(agentId?: string): Promise<{
    total: number;
    hot: number;
    underContract: number;
    thisMonthVolume: string;
  }> {
    // Total leads count
    const totalQuery = agentId 
      ? db.select({ count: count() }).from(leads).where(eq(leads.assignedAgentId, agentId))
      : db.select({ count: count() }).from(leads);
    const [totalResult] = await totalQuery;
    
    // Hot leads count
    const hotConditions = [eq(leads.status, 'hot')];
    if (agentId) {
      hotConditions.push(eq(leads.assignedAgentId, agentId));
    }
    const [hotResult] = await db.select({ count: count() }).from(leads).where(and(...hotConditions));

    // Under contract leads count
    const contractConditions = [eq(leads.status, 'under_contract')];
    if (agentId) {
      contractConditions.push(eq(leads.assignedAgentId, agentId));
    }
    const [contractResult] = await db.select({ count: count() }).from(leads).where(and(...contractConditions));

    return {
      total: totalResult.count,
      hot: hotResult.count,
      underContract: contractResult.count,
      thisMonthVolume: "$1.2M", // This would need actual calculation based on property values
    };
  }

  async createMarketplaceListing(listing: InsertMarketplaceListing): Promise<MarketplaceListing> {
    const [newListing] = await db
      .insert(marketplaceListings)
      .values(listing)
      .returning();
    return newListing;
  }

  async getMarketplaceListings(status?: string): Promise<MarketplaceListing[]> {
    let conditions = [];
    
    if (status) {
      conditions.push(eq(marketplaceListings.approvalStatus, status));
    }
    
    // Only show active listings
    conditions.push(eq(marketplaceListings.isActive, true));
    
    const query = conditions.length > 0 
      ? db.select().from(marketplaceListings).where(and(...conditions))
      : db.select().from(marketplaceListings);
    
    return await query.orderBy(desc(marketplaceListings.createdAt));
  }

  async approveMarketplaceListing(id: string, approvedBy: string): Promise<void> {
    await db
      .update(marketplaceListings)
      .set({
        approvalStatus: 'approved',
        approvedBy: approvedBy,
        approvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(marketplaceListings.id, id));
  }

  async rejectMarketplaceListing(id: string, rejectedBy: string, reason: string): Promise<void> {
    await db
      .update(marketplaceListings)
      .set({
        approvalStatus: 'rejected',
        approvedBy: rejectedBy,
        approvedAt: new Date(),
        rejectionReason: reason,
        updatedAt: new Date(),
      })
      .where(eq(marketplaceListings.id, id));
  }

  async getMarketplaceAnalytics(): Promise<{
    totalListings: number;
    pendingApproval: number;
    approvedThisMonth: number;
    rejectedThisMonth: number;
    totalRevenue: string;
    averagePrice: string;
  }> {
    // Total listings
    const [totalResult] = await db.select({ count: count() }).from(marketplaceListings);
    
    // Pending approval
    const [pendingResult] = await db
      .select({ count: count() })
      .from(marketplaceListings)
      .where(eq(marketplaceListings.approvalStatus, 'pending'));
    
    // This month's approved
    const thisMonthStart = new Date();
    thisMonthStart.setDate(1);
    thisMonthStart.setHours(0, 0, 0, 0);
    
    const [approvedResult] = await db
      .select({ count: count() })
      .from(marketplaceListings)
      .where(and(
        eq(marketplaceListings.approvalStatus, 'approved'),
        sql`${marketplaceListings.approvedAt} >= ${thisMonthStart}`
      ));
    
    // This month's rejected
    const [rejectedResult] = await db
      .select({ count: count() })
      .from(marketplaceListings)
      .where(and(
        eq(marketplaceListings.approvalStatus, 'rejected'),
        sql`${marketplaceListings.approvedAt} >= ${thisMonthStart}`
      ));

    // Average price of approved listings
    const [avgPriceResult] = await db
      .select({ avg: sql<string>`AVG(${marketplaceListings.askingPrice})` })
      .from(marketplaceListings)
      .where(eq(marketplaceListings.approvalStatus, 'approved'));

    const averagePrice = avgPriceResult.avg ? `$${Number(avgPriceResult.avg).toLocaleString()}` : '$0';
    const totalRevenue = `$${(Number(avgPriceResult.avg || 0) * approvedResult.count).toLocaleString()}`;

    return {
      totalListings: totalResult.count,
      pendingApproval: pendingResult.count,
      approvedThisMonth: approvedResult.count,
      rejectedThisMonth: rejectedResult.count,
      totalRevenue,
      averagePrice,
    };
  }

  async getMarketplaceListing(id: string): Promise<MarketplaceListing | undefined> {
    const [listing] = await db.select().from(marketplaceListings).where(eq(marketplaceListings.id, id));
    return listing;
  }

  async createBuyerProfile(profile: InsertBuyerProfile): Promise<BuyerProfile> {
    const [newProfile] = await db
      .insert(buyerProfiles)
      .values(profile)
      .returning();
    return newProfile;
  }

  async getBuyerProfile(userId: string): Promise<BuyerProfile | undefined> {
    const [profile] = await db.select().from(buyerProfiles).where(eq(buyerProfiles.userId, userId));
    return profile;
  }

  async createReferral(referral: InsertReferral): Promise<Referral> {
    const [newReferral] = await db
      .insert(referrals)
      .values(referral)
      .returning();
    return newReferral;
  }

  async getUserReferrals(userId: string): Promise<Referral[]> {
    return await db.select().from(referrals)
      .where(eq(referrals.referrerId, userId))
      .orderBy(desc(referrals.createdAt));
  }

  async createClosingTracker(tracker: InsertClosingTracker): Promise<ClosingTracker> {
    const [newTracker] = await db
      .insert(closingTrackers)
      .values(tracker)
      .returning();
    return newTracker;
  }

  async getClosingTracker(leadId: string): Promise<ClosingTracker | undefined> {
    const [tracker] = await db.select().from(closingTrackers).where(eq(closingTrackers.leadId, leadId));
    return tracker;
  }

  async updateClosingTracker(leadId: string, updates: Partial<InsertClosingTracker>): Promise<ClosingTracker | undefined> {
    const [updatedTracker] = await db
      .update(closingTrackers)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(closingTrackers.leadId, leadId))
      .returning();
    return updatedTracker;
  }

  async batchImportLeads(leadsData: Array<{
    firstName: string;
    lastName: string;
    address: string;
    city: string;
    state: string;
    zipCode: string;
    liens?: string;
    attorney?: string;
    notes?: string;
  }>, importedBy: string): Promise<{ created: number; errors: Array<{ index: number; error: string }> }> {
    let created = 0;
    const errors: Array<{ index: number; error: string }> = [];

    for (let i = 0; i < leadsData.length; i++) {
      try {
        const leadData = leadsData[i];
        
        // Create property first
        const property = await this.createProperty({
          address: leadData.address,
          city: leadData.city,
          state: leadData.state,
          zipCode: leadData.zipCode,
          propertyType: 'single_family', // Default for sheriff sale properties
          condition: 'needs_work', // Sheriff sale properties typically need work
          ownerId: importedBy,
        });

        // Compile notes with liens and attorney info
        let notes = leadData.notes || '';
        if (leadData.liens) {
          notes += `\n\nLiens: ${leadData.liens}`;
        }
        if (leadData.attorney) {
          notes += `\n\nAttorney: ${leadData.attorney}`;
        }

        // Create lead
        await this.createLead({
          propertyId: property.id,
          ownerName: `${leadData.firstName} ${leadData.lastName}`.trim(),
          leadType: 'foreclosure', // Sheriff sale leads are foreclosure type
          status: 'new',
          source: 'sheriff_sale',
          notes: notes.trim(),
          assignedAgentId: importedBy,
          skipTraced: false,
          compsRan: false,
          buyerSourced: false,
          buyerMarketing: false,
        });

        created++;
      } catch (error) {
        console.error(`Error importing lead ${i}:`, error);
        errors.push({
          index: i,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }

    return { created, errors };
  }
}

export const storage = new DatabaseStorage();
