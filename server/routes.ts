import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { insertPropertySchema, insertLeadSchema, insertMarketplaceListingSchema } from "@shared/schema";
import { z } from "zod";
import { scheduledTasks } from "./scheduledTasks";
import { sheriffSaleScraper } from "./sheriffSaleScraper";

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

  // Update lead status
  app.patch('/api/leads/:id/status', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!['agent', 'wholesaler'].includes(user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const leadId = req.params.id;
      const { status } = req.body;
      
      if (!status) {
        return res.status(400).json({ message: "Status is required" });
      }

      const validStatuses = ['new', 'hot', 'contacted', 'qualified', 'under_contract', 'pending', 'closed', 'dead'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ message: "Invalid status value" });
      }

      const updatedLead = await storage.updateLead(leadId, { status });
      res.json(updatedLead);
    } catch (error) {
      console.error("Error updating lead status:", error);
      res.status(500).json({ message: "Failed to update lead status" });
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
      const updatedLead = await storage.updateLead(leadId, req.body);
      res.json(updatedLead);
    } catch (error) {
      console.error("Error updating lead:", error);
      res.status(500).json({ message: "Failed to update lead" });
    }
  });

  // Update lead status specifically
  app.patch('/api/leads/:id/status', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!['agent', 'wholesaler'].includes(user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const leadId = req.params.id;
      const { status } = req.body;
      
      if (!status) {
        return res.status(400).json({ message: "Status is required" });
      }

      const validStatuses = ['new', 'contacted', 'hot', 'qualified', 'under_contract', 'pending', 'closed', 'dead'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ message: "Invalid status value" });
      }

      const lead = await storage.getLead(leadId);
      if (!lead) {
        return res.status(404).json({ message: "Lead not found" });
      }

      const updatedLead = await storage.updateLead(leadId, { status });
      res.json(updatedLead);
    } catch (error) {
      console.error("Error updating lead status:", error);
      res.status(500).json({ message: "Failed to update lead status" });
    }
  });

  // Manual trigger for probate scraper
  app.post('/api/probate/trigger', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!['agent', 'wholesaler'].includes(user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const result = await scheduledTasks.triggerManualProbateCheck(userId);
      
      if (result.success) {
        res.json({
          message: result.message,
          imported: result.imported,
          errors: result.errors
        });
      } else {
        res.status(500).json({ message: result.message });
      }
    } catch (error) {
      console.error("Error triggering probate check:", error);
      res.status(500).json({ message: "Failed to trigger probate check" });
    }
  });

  // Import leads from sheriff sale data
  app.post('/api/leads/import', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!['agent', 'wholesaler'].includes(user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const { leads: leadsData } = req.body;
      
      if (!Array.isArray(leadsData) || leadsData.length === 0) {
        return res.status(400).json({ message: "Invalid leads data - must be a non-empty array" });
      }

      // Validate required fields for each lead
      for (let i = 0; i < leadsData.length; i++) {
        const lead = leadsData[i];
        if (!lead.firstName || !lead.lastName || !lead.address || !lead.city || !lead.state || !lead.zipCode) {
          return res.status(400).json({ 
            message: `Invalid lead data at index ${i} - missing required fields: firstName, lastName, address, city, state, zipCode` 
          });
        }
      }

      const result = await storage.batchImportLeads(leadsData, userId);
      
      res.status(201).json({
        message: `Import completed: ${result.created} leads created`,
        created: result.created,
        errors: result.errors
      });
    } catch (error) {
      console.error("Error importing leads:", error);
      res.status(500).json({ message: "Failed to import leads" });
    }
  });

  // Marketplace routes
  app.get('/api/marketplace', async (req, res) => {
    try {
      const listings = await storage.getMarketplaceListings('approved');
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

  // Marketplace routes
  // Get marketplace listings (public - only approved listings)
  app.get('/api/marketplace', async (req, res) => {
    try {
      const listings = await storage.getMarketplaceListings('approved');
      res.json(listings);
    } catch (error) {
      console.error("Error fetching marketplace listings:", error);
      res.status(500).json({ message: "Failed to fetch listings" });
    }
  });

  // Post new deal to marketplace (professionals only)
  app.post('/api/marketplace', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!['agent', 'wholesaler'].includes(user?.role || '')) {
        return res.status(403).json({ message: "Only professionals can post deals" });
      }

      // Create property first
      const property = await storage.createProperty({
        address: req.body.address,
        city: req.body.city,
        state: req.body.state,
        zipCode: req.body.zipCode,
        propertyType: req.body.propertyType,
        condition: 'good', // Default for marketplace listings
        ownerId: userId,
      });

      // Create marketplace listing
      const listing = await storage.createMarketplaceListing({
        propertyId: property.id,
        sellerId: userId,
        title: req.body.title,
        description: req.body.description,
        askingPrice: req.body.askingPrice.toString(),
        approvalStatus: 'pending',
      });

      res.status(201).json({ 
        message: "Deal submitted for approval",
        listingId: listing.id 
      });
    } catch (error) {
      console.error("Error creating marketplace listing:", error);
      res.status(500).json({ message: "Failed to create listing" });
    }
  });

  // Team routes (team members only)
  // Get pending listings for approval
  app.get('/api/team/pending-listings', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (user?.role !== 'team') {
        return res.status(403).json({ message: "Access denied" });
      }

      const listings = await storage.getMarketplaceListings('pending');
      res.json(listings);
    } catch (error) {
      console.error("Error fetching pending listings:", error);
      res.status(500).json({ message: "Failed to fetch pending listings" });
    }
  });

  // Get marketplace analytics
  app.get('/api/team/analytics', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (user?.role !== 'team') {
        return res.status(403).json({ message: "Access denied" });
      }

      const analytics = await storage.getMarketplaceAnalytics();
      res.json(analytics);
    } catch (error) {
      console.error("Error fetching analytics:", error);
      res.status(500).json({ message: "Failed to fetch analytics" });
    }
  });

  // Approve listing
  app.post('/api/team/listings/:listingId/approve', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (user?.role !== 'team') {
        return res.status(403).json({ message: "Access denied" });
      }

      await storage.approveMarketplaceListing(req.params.listingId, userId);
      res.json({ message: "Listing approved" });
    } catch (error) {
      console.error("Error approving listing:", error);
      res.status(500).json({ message: "Failed to approve listing" });
    }
  });

  // Reject listing
  app.post('/api/team/listings/:listingId/reject', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (user?.role !== 'team') {
        return res.status(403).json({ message: "Access denied" });
      }

      await storage.rejectMarketplaceListing(req.params.listingId, userId, req.body.reason);
      res.json({ message: "Listing rejected" });
    } catch (error) {
      console.error("Error rejecting listing:", error);
      res.status(500).json({ message: "Failed to reject listing" });
    }
  });

  // Sheriff Sale Automation API endpoints
  
  // Manual trigger for sheriff sale check
  app.post('/api/sheriff-sale/check', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!['agent', 'wholesaler', 'team'].includes(user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      console.log(`🔧 Manual sheriff sale check triggered by user: ${userId}`);
      const result = await scheduledTasks.triggerManualCheck(userId);
      
      if (result.success) {
        res.json({
          message: result.message,
          imported: result.imported || 0,
          errors: result.errors || 0
        });
      } else {
        res.status(500).json({ 
          message: result.message 
        });
      }
    } catch (error) {
      console.error("Error in manual sheriff sale check:", error);
      res.status(500).json({ message: "Failed to check sheriff sale" });
    }
  });

  // Get sheriff sale monitoring status
  app.get('/api/sheriff-sale/status', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!['agent', 'wholesaler', 'team'].includes(user?.role || '')) {
        return res.status(403).json({ message: "Access denied" });
      }

      const status = scheduledTasks.getStatus();
      res.json(status);
    } catch (error) {
      console.error("Error getting sheriff sale status:", error);
      res.status(500).json({ message: "Failed to get status" });
    }
  });

  // Test PDF parser with a specific file
  app.post('/api/sheriff-sale/test-parser', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (user?.role !== 'team') {
        return res.status(403).json({ message: "Access denied - admin only" });
      }

      const { pdfUrl } = req.body;
      if (!pdfUrl) {
        return res.status(400).json({ message: "PDF URL required" });
      }

      console.log(`🧪 Testing PDF parser with URL: ${pdfUrl}`);
      
      // This would be a more complex implementation to download and parse a specific PDF
      res.json({ 
        message: "PDF parser testing endpoint - implementation needed for specific URL parsing" 
      });
      
    } catch (error) {
      console.error("Error testing PDF parser:", error);
      res.status(500).json({ message: "Failed to test parser" });
    }
  });

  console.log('🗓️ Sheriff sale automation system initialized');

  const httpServer = createServer(app);
  return httpServer;
}
