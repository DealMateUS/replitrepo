import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { insertPropertySchema, insertLeadSchema, insertMarketplaceListingSchema } from "@shared/schema";
import { z } from "zod";

const propertySubmissionSchema = insertPropertySchema.extend({
  ownerName: z.string().min(1),
  ownerPhone: z.string().optional(),
  ownerEmail: z.string().email(),
});

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware
  await setupAuth(app);

  // Auth routes
  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Property submission (for homeowners)
  app.post('/api/properties/submit', async (req, res) => {
    try {
      const validatedData = propertySubmissionSchema.parse(req.body);
      const { ownerName, ownerPhone, ownerEmail, ...propertyData } = validatedData;

      // Create property
      const property = await storage.createProperty(propertyData);

      // Create lead from property submission
      const lead = await storage.createLead({
        propertyId: property.id,
        ownerName,
        ownerPhone,
        ownerEmail,
        leadType: 'homeowner_submission',
        source: 'website_form',
        status: 'new',
      });

      res.status(201).json({ 
        message: "Property submitted successfully. We'll contact you within 24 hours.",
        propertyId: property.id,
        leadId: lead.id 
      });
    } catch (error) {
      console.error("Error submitting property:", error);
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid data", errors: error.errors });
      } else {
        res.status(500).json({ message: "Failed to submit property" });
      }
    }
  });

  // Lead management routes (protected)
  app.get('/api/leads', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!['agent', 'wholesaler'].includes(user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const leads = await storage.getLeads({ assignedAgentId: userId });
      res.json(leads);
    } catch (error) {
      console.error("Error fetching leads:", error);
      res.status(500).json({ message: "Failed to fetch leads" });
    }
  });

  app.get('/api/leads/stats', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!['agent', 'wholesaler'].includes(user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const stats = await storage.getLeadStats(userId);
      res.json(stats);
    } catch (error) {
      console.error("Error fetching lead stats:", error);
      res.status(500).json({ message: "Failed to fetch lead stats" });
    }
  });

  app.post('/api/leads', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!['agent', 'wholesaler'].includes(user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const validatedData = insertLeadSchema.parse({
        ...req.body,
        assignedAgentId: userId,
      });

      const lead = await storage.createLead(validatedData);
      res.status(201).json(lead);
    } catch (error) {
      console.error("Error creating lead:", error);
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid data", errors: error.errors });
      } else {
        res.status(500).json({ message: "Failed to create lead" });
      }
    }
  });

  app.patch('/api/leads/:id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!['agent', 'wholesaler'].includes(user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const leadId = req.params.id;
      const lead = await storage.getLead(leadId);
      
      if (!lead || lead.assignedAgentId !== userId) {
        return res.status(404).json({ message: "Lead not found" });
      }

      const updatedLead = await storage.updateLead(leadId, req.body);
      res.json(updatedLead);
    } catch (error) {
      console.error("Error updating lead:", error);
      res.status(500).json({ message: "Failed to update lead" });
    }
  });

  // Marketplace routes
  app.get('/api/marketplace', async (req, res) => {
    try {
      const listings = await storage.getMarketplaceListings({ isActive: true });
      res.json(listings);
    } catch (error) {
      console.error("Error fetching marketplace listings:", error);
      res.status(500).json({ message: "Failed to fetch marketplace listings" });
    }
  });

  app.post('/api/marketplace', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!['agent', 'buyer'].includes(user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const validatedData = insertMarketplaceListingSchema.parse({
        ...req.body,
        sellerId: userId,
      });

      const listing = await storage.createMarketplaceListing(validatedData);
      res.status(201).json(listing);
    } catch (error) {
      console.error("Error creating marketplace listing:", error);
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid data", errors: error.errors });
      } else {
        res.status(500).json({ message: "Failed to create marketplace listing" });
      }
    }
  });

  // Address autocomplete endpoint (placeholder for implementation)
  app.get('/api/addresses/autocomplete', async (req, res) => {
    const query = req.query.q as string;
    
    if (!query || query.length < 3) {
      return res.json([]);
    }

    // This would integrate with a real address API like Google Places API
    // For now, returning a structured response that can be replaced with real implementation
    res.json([
      {
        address: `${query} Main Street, Austin, TX 78701`,
        city: 'Austin',
        state: 'TX',
        zipCode: '78701',
      },
      {
        address: `${query} Oak Avenue, Austin, TX 78702`,
        city: 'Austin',
        state: 'TX',
        zipCode: '78702',
      },
    ]);
  });

  const httpServer = createServer(app);
  return httpServer;
}
