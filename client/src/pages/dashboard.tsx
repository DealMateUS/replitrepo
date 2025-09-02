import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { isUnauthorizedError } from "@/lib/authUtils";
import type { Lead } from "@shared/schema";

export default function Dashboard() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { toast } = useToast();
  const [activeSection, setActiveSection] = useState('leads');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showAddLeadDialog, setShowAddLeadDialog] = useState(false);
  const [showCreateListingDialog, setShowCreateListingDialog] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importData, setImportData] = useState('');
  const [showLeadDetailDialog, setShowLeadDetailDialog] = useState(false);
  const [showAddNoteDialog, setShowAddNoteDialog] = useState(false);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [isEditingLead, setIsEditingLead] = useState(false);
  const [editLeadData, setEditLeadData] = useState<Partial<Lead>>({});

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      toast({
        title: "Unauthorized",
        description: "You are logged out. Logging in again...",
        variant: "destructive",
      });
      setTimeout(() => {
        window.location.href = "/api/login";
      }, 500);
      return;
    }
  }, [isAuthenticated, isLoading, toast]);

  // Check if user is a professional (agent or wholesaler)
  const isProfessional = (user as any)?.role === 'agent' || (user as any)?.role === 'wholesaler';

  // Fetch lead stats
  const { data: leadStats } = useQuery<{
    total: number;
    hot: number;
    underContract: number;
    thisMonthVolume: string;
  }>({
    queryKey: ['/api/leads/stats'],
    enabled: isAuthenticated && isProfessional,
    retry: false,
  });

  // Fetch leads
  const { data: leads = [], isLoading: leadsLoading } = useQuery<Lead[]>({
    queryKey: ['/api/leads'],
    enabled: isAuthenticated && isProfessional,
    retry: false,
  });

  // Fetch marketplace listings
  const { data: marketplaceListings = [], isLoading: listingsLoading } = useQuery<any[]>({
    queryKey: ['/api/marketplace'],
    retry: false,
  });

  // Create lead mutation
  const createLeadMutation = useMutation({
    mutationFn: async (leadData: {
      ownerName: string;
      ownerPhone?: string;
      ownerEmail?: string;
      leadType: string;
      source: string;
      address?: string;
      city?: string;
      state?: string;
      zipCode?: string;
      propertyType?: string;
      condition?: string;
      notes?: string;
    }) => {
      return apiRequest('POST', '/api/leads', leadData);
    },
    onSuccess: () => {
      toast({
        title: "Lead Created",
        description: "New lead has been added to your pipeline.",
      });
      setShowAddLeadDialog(false);
      queryClient.invalidateQueries({ queryKey: ['/api/leads'] });
      queryClient.invalidateQueries({ queryKey: ['/api/leads/stats'] });
    },
    onError: (error) => {
      console.error('Lead creation error:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to create lead. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Import leads mutation
  const importLeadsMutation = useMutation({
    mutationFn: async (leadsData: Array<{
      firstName: string;
      lastName: string;
      address: string;
      city: string;
      state: string;
      zipCode: string;
      liens?: string;
      attorney?: string;
      notes?: string;
    }>) => {
      return apiRequest('POST', '/api/leads/import', { leads: leadsData });
    },
    onSuccess: async (response) => {
      const data = await response.json();
      toast({
        title: "Import Successful",
        description: `${data.created} leads imported successfully from sheriff sale data.`,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/leads'] });
      setShowImportModal(false);
      setImportData('');
    },
    onError: (error) => {
      console.error("Import error:", error);
      toast({
        title: "Import Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Create marketplace listing mutation
  const createListingMutation = useMutation({
    mutationFn: async (listingData: {
      title: string;
      description: string;
      address: string;
      city: string;
      state: string;
      zipCode: string;
      propertyType: string;
      askingPrice: string;
    }) => {
      return apiRequest('POST', '/api/marketplace', listingData);
    },
    onSuccess: () => {
      toast({
        title: "Listing Created",
        description: "Your property listing has been submitted for team approval.",
      });
      setShowCreateListingDialog(false);
      queryClient.invalidateQueries({ queryKey: ['/api/marketplace'] });
    },
    onError: (error) => {
      console.error('Listing creation error:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to create listing. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Filter leads based on search and status
  const filteredLeads = leads.filter((lead: Lead) => {
    const matchesSearch = !searchQuery || 
      lead.ownerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.ownerEmail?.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' || lead.status === statusFilter;
    
    return matchesSearch && matchesStatus;
  });

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'hot': return 'destructive';
      case 'qualified': return 'default';
      case 'under_contract': return 'secondary';
      case 'closed': return 'secondary';
      case 'dead': return 'outline';
      default: return 'outline';
    }
  };

  const getLeadTypeBadgeVariant = (type: string) => {
    switch (type) {
      case 'foreclosure': return 'destructive';
      case 'probate': return 'default';
      case 'homeowner_submission': return 'secondary';
      default: return 'outline';
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user || !isProfessional) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="w-full max-w-md mx-4">
          <CardContent className="pt-6 text-center">
            <h1 className="text-2xl font-bold text-foreground mb-4">Access Denied</h1>
            <p className="text-muted-foreground mb-4">
              This dashboard is only available to real estate professionals (agents and wholesalers).
            </p>
            <Button onClick={() => window.location.href = '/'}>
              Go to Homepage
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/20">
      {/* Dashboard Header */}
      <div className="bg-card border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-4">
              <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
                <span className="text-primary-foreground font-bold text-lg">D</span>
              </div>
              <div>
                <h1 className="text-xl font-bold text-foreground">DealMate Dashboard</h1>
                <p className="text-sm text-muted-foreground">Professional CRM & Lead Management - {(user as any)?.role === 'agent' ? 'Agent' : 'Wholesaler'}</p>
              </div>
            </div>
            
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                {(user as any)?.profileImageUrl && (
                  <img 
                    src={(user as any).profileImageUrl} 
                    alt="User avatar" 
                    className="w-8 h-8 rounded-full"
                    data-testid="img-avatar"
                  />
                )}
                <span className="text-sm font-medium text-foreground" data-testid="text-username">
                  {(user as any)?.firstName} {(user as any)?.lastName}
                </span>
              </div>
              
              <Button 
                variant="ghost" 
                size="sm"
                onClick={() => window.location.href = '/api/logout'}
                data-testid="button-logout"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/>
                </svg>
              </Button>
            </div>
          </div>
        </div>
      </div>
      
      {/* Dashboard Navigation */}
      <div className="bg-card border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex space-x-8">
            <button 
              className={`py-4 px-2 border-b-2 font-medium text-sm ${
                activeSection === 'leads' 
                  ? 'border-primary text-primary' 
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
              onClick={() => setActiveSection('leads')}
              data-testid="button-nav-leads"
            >
              Leads
            </button>
            <button 
              className={`py-4 px-2 border-b-2 font-medium text-sm ${
                activeSection === 'marketplace' 
                  ? 'border-primary text-primary' 
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
              onClick={() => setActiveSection('marketplace')}
              data-testid="button-nav-marketplace"
            >
              Marketplace
            </button>
            <button 
              className={`py-4 px-2 border-b-2 font-medium text-sm ${
                activeSection === 'buyers' 
                  ? 'border-primary text-primary' 
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
              onClick={() => setActiveSection('buyers')}
              data-testid="button-nav-buyers"
            >
              Buyers
            </button>
            <button 
              className={`py-4 px-2 border-b-2 font-medium text-sm ${
                activeSection === 'referrals' 
                  ? 'border-primary text-primary' 
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
              onClick={() => setActiveSection('referrals')}
              data-testid="button-nav-referrals"
            >
              Referrals
            </button>
          </nav>
        </div>
      </div>
      
      {/* Dashboard Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeSection === 'leads' && (
          <div>
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-foreground">Lead Management</h2>
              <div className="flex gap-3">
                <Button 
                  variant="outline" 
                  onClick={async () => {
                    try {
                      const response = await fetch('/api/sheriff-sale/check', {
                        method: 'POST',
                        credentials: 'include'
                      });
                      const result = await response.json();
                      
                      if (response.ok) {
                        toast({
                          title: "Sheriff Sale Check Complete",
                          description: result.message + (result.imported ? ` (${result.imported} leads imported)` : ''),
                        });
                      } else {
                        toast({
                          title: "Check Failed",
                          description: result.message || 'Failed to check sheriff sale',
                          variant: "destructive",
                        });
                      }
                    } catch (error) {
                      toast({
                        title: "Error",
                        description: "Failed to connect to sheriff sale system",
                        variant: "destructive",
                      });
                    }
                  }}
                  data-testid="button-sheriff-sale-check"
                >
                  🏛️ Check Sheriff Sales
                </Button>
                <Button 
                  variant="outline" 
                  onClick={async () => {
                    try {
                      const response = await fetch('/api/probate/trigger', {
                        method: 'POST',
                        credentials: 'include'
                      });
                      const result = await response.json();
                      
                      if (response.ok) {
                        toast({
                          title: "Probate Check Complete",
                          description: result.message + (result.imported ? ` (${result.imported} leads imported)` : ''),
                        });
                        if (result.imported && result.imported > 0) {
                          queryClient.invalidateQueries({ queryKey: ['/api/leads'] });
                          queryClient.invalidateQueries({ queryKey: ['/api/leads/stats'] });
                        }
                      } else {
                        toast({
                          title: "Probate Check Failed",
                          description: result.message || 'Failed to check probate cases',
                          variant: "destructive",
                        });
                      }
                    } catch (error) {
                      toast({
                        title: "Error",
                        description: "Failed to connect to probate system",
                        variant: "destructive",
                      });
                    }
                  }}
                  data-testid="button-probate-check"
                >
                  ⚖️ Check Probate Cases
                </Button>
                <Dialog open={showAddLeadDialog} onOpenChange={setShowAddLeadDialog}>
                  <DialogTrigger asChild>
                    <Button data-testid="button-add-lead">
                      Add New Lead
                    </Button>
                  </DialogTrigger>
                <DialogContent className="max-w-2xl">
                  <DialogHeader>
                    <DialogTitle>Add New Lead</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={(e) => {
                    e.preventDefault();
                    const formData = new FormData(e.currentTarget);
                    
                    const leadData = {
                      ownerName: formData.get('ownerName') as string,
                      ownerPhone: formData.get('ownerPhone') as string || undefined,
                      ownerEmail: formData.get('ownerEmail') as string || undefined,
                      leadType: formData.get('leadType') as string,
                      source: formData.get('source') as string,
                      notes: [
                        formData.get('notes') as string || '',
                        formData.get('address') ? `Address: ${formData.get('address')}` : '',
                        formData.get('city') ? `City: ${formData.get('city')}` : '',
                        formData.get('state') ? `State: ${formData.get('state')}` : '',
                        formData.get('zipCode') ? `Zip: ${formData.get('zipCode')}` : '',
                        formData.get('propertyType') ? `Property Type: ${formData.get('propertyType')}` : '',
                        formData.get('condition') ? `Condition: ${formData.get('condition')}` : '',
                      ].filter(Boolean).join('\n') || undefined,
                    };

                    createLeadMutation.mutate(leadData);
                  }} className="space-y-4">
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="ownerName">Owner Name *</Label>
                        <Input 
                          id="ownerName" 
                          name="ownerName" 
                          placeholder="John Doe" 
                          required 
                          data-testid="input-owner-name"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="ownerPhone">Phone</Label>
                        <Input 
                          id="ownerPhone" 
                          name="ownerPhone" 
                          placeholder="(555) 123-4567" 
                          data-testid="input-owner-phone"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="ownerEmail">Email</Label>
                      <Input 
                        id="ownerEmail" 
                        name="ownerEmail" 
                        type="email"
                        placeholder="john@example.com" 
                        data-testid="input-owner-email"
                      />
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="leadType">Lead Type *</Label>
                        <Select name="leadType" required>
                          <SelectTrigger data-testid="select-lead-type">
                            <SelectValue placeholder="Select lead type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="foreclosure">Foreclosure</SelectItem>
                            <SelectItem value="referral">Referral</SelectItem>
                            <SelectItem value="back_taxes">Back Taxes</SelectItem>
                            <SelectItem value="probate">Probate</SelectItem>
                            <SelectItem value="vacant_land">Vacant Land</SelectItem>
                            <SelectItem value="tired_landlord">Tired Landlord</SelectItem>
                            <SelectItem value="homeowner_submission">Homeowner Submission</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="source">Source *</Label>
                        <Select name="source" required>
                          <SelectTrigger data-testid="select-source">
                            <SelectValue placeholder="Select source" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="website_form">Website Form</SelectItem>
                            <SelectItem value="referral">Referral</SelectItem>
                            <SelectItem value="skip_trace">Skip Trace</SelectItem>
                            <SelectItem value="manual">Manual Entry</SelectItem>
                            <SelectItem value="cold_call">Cold Call</SelectItem>
                            <SelectItem value="direct_mail">Direct Mail</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="address">Property Address</Label>
                      <Input 
                        id="address" 
                        name="address" 
                        placeholder="123 Main Street" 
                        data-testid="input-address"
                      />
                    </div>
                    
                    <div className="grid grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="city">City</Label>
                        <Input 
                          id="city" 
                          name="city" 
                          placeholder="Austin" 
                          data-testid="input-city"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="state">State</Label>
                        <Input 
                          id="state" 
                          name="state" 
                          placeholder="TX" 
                          data-testid="input-state"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="zipCode">Zip Code</Label>
                        <Input 
                          id="zipCode" 
                          name="zipCode" 
                          placeholder="78701" 
                          data-testid="input-zip-code"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="propertyType">Property Type</Label>
                        <Select name="propertyType">
                          <SelectTrigger data-testid="select-property-type">
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="single_family">Single Family</SelectItem>
                            <SelectItem value="townhouse">Townhouse</SelectItem>
                            <SelectItem value="condo">Condo</SelectItem>
                            <SelectItem value="multi_family">Multi Family</SelectItem>
                            <SelectItem value="vacant_land">Vacant Land</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="condition">Condition</Label>
                        <Select name="condition">
                          <SelectTrigger data-testid="select-condition">
                            <SelectValue placeholder="Select condition" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="excellent">Excellent</SelectItem>
                            <SelectItem value="good">Good</SelectItem>
                            <SelectItem value="fair">Fair</SelectItem>
                            <SelectItem value="poor">Poor</SelectItem>
                            <SelectItem value="needs_rehab">Needs Rehab</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="notes">Notes</Label>
                      <Textarea 
                        id="notes" 
                        name="notes" 
                        placeholder="Additional notes about the lead..."
                        rows={3}
                        data-testid="textarea-notes"
                      />
                    </div>
                    
                    <div className="flex justify-end gap-2 pt-4">
                      <Button 
                        type="button" 
                        variant="outline" 
                        onClick={() => setShowAddLeadDialog(false)}
                        data-testid="button-cancel-lead"
                      >
                        Cancel
                      </Button>
                      <Button 
                        type="submit" 
                        disabled={createLeadMutation.isPending}
                        data-testid="button-submit-lead"
                      >
                        {createLeadMutation.isPending ? 'Creating...' : 'Create Lead'}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
              </div>
            </div>
            
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              <Card>
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Total Leads</p>
                      <p className="text-3xl font-bold text-foreground" data-testid="stat-total-leads">
                        {leadStats?.total || 0}
                      </p>
                    </div>
                    <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
                      <svg className="w-6 h-6 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/>
                      </svg>
                    </div>
                  </div>
                  <div className="mt-2">
                    <span className="text-secondary text-sm">Active pipeline</span>
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Hot Leads</p>
                      <p className="text-3xl font-bold text-foreground" data-testid="stat-hot-leads">
                        {leadStats?.hot || 0}
                      </p>
                    </div>
                    <div className="w-12 h-12 bg-accent/10 rounded-lg flex items-center justify-center">
                      <svg className="w-6 h-6 text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"/>
                      </svg>
                    </div>
                  </div>
                  <div className="mt-2">
                    <span className="text-accent text-sm">Requires attention</span>
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Under Contract</p>
                      <p className="text-3xl font-bold text-foreground" data-testid="stat-under-contract">
                        {leadStats?.underContract || 0}
                      </p>
                    </div>
                    <div className="w-12 h-12 bg-secondary/10 rounded-lg flex items-center justify-center">
                      <svg className="w-6 h-6 text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                      </svg>
                    </div>
                  </div>
                  <div className="mt-2">
                    <span className="text-secondary text-sm">Expected to close</span>
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">This Month</p>
                      <p className="text-3xl font-bold text-foreground" data-testid="stat-volume">
                        {leadStats?.thisMonthVolume || "$0"}
                      </p>
                    </div>
                    <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
                      <svg className="w-6 h-6 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1"/>
                      </svg>
                    </div>
                  </div>
                  <div className="mt-2">
                    <span className="text-primary text-sm">Volume processed</span>
                  </div>
                </CardContent>
              </Card>
            </div>
            
            {/* Leads Table */}
            <Card>
              <CardContent className="p-0">
                <div className="px-6 py-4 border-b border-border">
                  <div className="flex justify-between items-center">
                    <h3 className="text-lg font-semibold text-foreground">Recent Leads</h3>
                    <div className="flex items-center space-x-3">
                      <Select value={statusFilter} onValueChange={setStatusFilter}>
                        <SelectTrigger className="w-40" data-testid="select-status-filter">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Statuses</SelectItem>
                          <SelectItem value="new">New</SelectItem>
                          <SelectItem value="hot">Hot</SelectItem>
                          <SelectItem value="contacted">Contacted</SelectItem>
                          <SelectItem value="qualified">Qualified</SelectItem>
                          <SelectItem value="under_contract">Under Contract</SelectItem>
                          <SelectItem value="pending">Pending</SelectItem>
                          <SelectItem value="closed">Closed</SelectItem>
                        </SelectContent>
                      </Select>
                      <Input 
                        type="search" 
                        placeholder="Search leads..." 
                        className="w-60"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        data-testid="input-search-leads"
                      />
                    </div>
                  </div>
                </div>
                
                <div className="overflow-x-auto">
                  {leadsLoading ? (
                    <div className="p-6 text-center">
                      <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                      <p className="text-muted-foreground">Loading leads...</p>
                    </div>
                  ) : filteredLeads.length === 0 ? (
                    <div className="p-6 text-center">
                      <p className="text-muted-foreground">No leads found matching your criteria.</p>
                    </div>
                  ) : (
                    <table className="w-full">
                      <thead className="bg-muted/30">
                        <tr>
                          <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Owner</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Contact</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Type</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Status</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Source</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="bg-card divide-y divide-border">
                        {filteredLeads.map((lead: Lead) => (
                          <tr key={lead.id} className="hover:bg-muted/10" data-testid={`row-lead-${lead.id}`}>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="text-sm font-medium text-foreground">{lead.ownerName}</div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="text-sm text-foreground">{lead.ownerEmail}</div>
                              {lead.ownerPhone && (
                                <div className="text-sm text-muted-foreground">{lead.ownerPhone}</div>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <Badge variant={getLeadTypeBadgeVariant(lead.leadType)}>
                                {lead.leadType.replace('_', ' ')}
                              </Badge>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <Select 
                                value={lead.status} 
                                onValueChange={async (newStatus) => {
                                  try {
                                    await fetch(`/api/leads/${lead.id}/status`, {
                                      method: 'PATCH',
                                      headers: { 'Content-Type': 'application/json' },
                                      credentials: 'include',
                                      body: JSON.stringify({ status: newStatus })
                                    });
                                    
                                    toast({
                                      title: "Status Updated",
                                      description: `Lead status changed to ${newStatus.replace('_', ' ')}`
                                    });
                                    
                                    // Refresh the leads
                                    queryClient.invalidateQueries({ queryKey: ['/api/leads'] });
                                  } catch (error) {
                                    toast({
                                      title: "Error",
                                      description: "Failed to update status",
                                      variant: "destructive"
                                    });
                                  }
                                }}
                              >
                                <SelectTrigger className="w-32 h-8">
                                  <Badge variant={getStatusBadgeVariant(lead.status)} className="text-xs">
                                    {lead.status.replace('_', ' ')}
                                  </Badge>
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="new">New</SelectItem>
                                  <SelectItem value="contacted">Contacted</SelectItem>
                                  <SelectItem value="hot">Hot</SelectItem>
                                  <SelectItem value="qualified">Qualified</SelectItem>
                                  <SelectItem value="under_contract">Under Contract</SelectItem>
                                  <SelectItem value="pending">Pending</SelectItem>
                                  <SelectItem value="closed">Closed</SelectItem>
                                  <SelectItem value="dead">Dead</SelectItem>
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                              {lead.source?.replace('_', ' ') || 'Unknown'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                              <div className="flex items-center space-x-2">
                                {lead.ownerPhone && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => window.open(`tel:${lead.ownerPhone}`, '_self')}
                                    data-testid={`button-call-${lead.id}`}
                                    className="text-green-600 hover:text-green-700"
                                  >
                                    📞
                                  </Button>
                                )}
                                {lead.ownerEmail && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => window.open(`mailto:${lead.ownerEmail}`, '_blank')}
                                    data-testid={`button-email-${lead.id}`}
                                    className="text-blue-600 hover:text-blue-700"
                                  >
                                    ✉️
                                  </Button>
                                )}
                                <Button 
                                  variant="ghost" 
                                  size="sm" 
                                  onClick={() => {
                                    setSelectedLead(lead);
                                    setShowLeadDetailDialog(true);
                                  }}
                                  data-testid={`button-view-lead-${lead.id}`}
                                >
                                  👁️
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedLead(lead);
                                    setShowAddNoteDialog(true);
                                  }}
                                  data-testid={`button-note-${lead.id}`}
                                  className="text-yellow-600 hover:text-yellow-700"
                                >
                                  📝
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {activeSection === 'marketplace' && (
          <div>
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-foreground">Marketplace</h2>
              {isProfessional && (
                <Dialog open={showCreateListingDialog} onOpenChange={setShowCreateListingDialog}>
                  <DialogTrigger asChild>
                    <Button data-testid="button-create-listing">
                      Create Listing
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>Create Property Listing</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={(e) => {
                      e.preventDefault();
                      const formData = new FormData(e.currentTarget);
                      
                      const listingData = {
                        title: formData.get('title') as string,
                        description: formData.get('description') as string,
                        address: formData.get('address') as string,
                        city: formData.get('city') as string,
                        state: formData.get('state') as string,
                        zipCode: formData.get('zipCode') as string,
                        propertyType: formData.get('propertyType') as string,
                        askingPrice: formData.get('askingPrice') as string,
                      };

                      createListingMutation.mutate(listingData);
                    }} className="space-y-6">
                      
                      {/* Listing Title */}
                      <div className="space-y-2">
                        <Label htmlFor="title">Listing Title *</Label>
                        <Input 
                          id="title" 
                          name="title" 
                          placeholder="Beautiful 3BR/2BA Single Family Home - Investment Opportunity" 
                          required 
                          data-testid="input-listing-title"
                          className="text-sm"
                        />
                        <p className="text-xs text-muted-foreground">Create an attractive title that highlights the key selling points</p>
                      </div>

                      {/* Property Address */}
                      <div className="grid grid-cols-1 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="address">Property Address *</Label>
                          <Input 
                            id="address" 
                            name="address" 
                            placeholder="123 Main Street" 
                            required 
                            data-testid="input-listing-address"
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-4">
                          <div className="space-y-2">
                            <Label htmlFor="city">City *</Label>
                            <Input 
                              id="city" 
                              name="city" 
                              placeholder="Austin" 
                              required 
                              data-testid="input-listing-city"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="state">State *</Label>
                            <Input 
                              id="state" 
                              name="state" 
                              placeholder="TX" 
                              required 
                              data-testid="input-listing-state"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="zipCode">Zip Code *</Label>
                            <Input 
                              id="zipCode" 
                              name="zipCode" 
                              placeholder="78701" 
                              required 
                              data-testid="input-listing-zip"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Property Details */}
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="propertyType">Property Type *</Label>
                          <Select name="propertyType" required>
                            <SelectTrigger data-testid="select-listing-property-type">
                              <SelectValue placeholder="Select property type" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="single_family">Single Family Home</SelectItem>
                              <SelectItem value="townhouse">Townhouse</SelectItem>
                              <SelectItem value="condo">Condo/Apartment</SelectItem>
                              <SelectItem value="multi_family">Multi Family (2-4 units)</SelectItem>
                              <SelectItem value="vacant_land">Vacant Land</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="askingPrice">Asking Price *</Label>
                          <Input 
                            id="askingPrice" 
                            name="askingPrice" 
                            type="number" 
                            min="1"
                            step="1000"
                            placeholder="250000" 
                            required 
                            data-testid="input-listing-price"
                          />
                          <p className="text-xs text-muted-foreground">Enter price without commas or dollar sign</p>
                        </div>
                      </div>
                      
                      {/* Property Description */}
                      <div className="space-y-2">
                        <Label htmlFor="description">Property Description *</Label>
                        <Textarea 
                          id="description" 
                          name="description" 
                          placeholder="Describe the property condition, key features, renovation needs, potential ARV, and why this is a great investment opportunity..."
                          rows={6}
                          required
                          data-testid="textarea-listing-description"
                        />
                        <p className="text-xs text-muted-foreground">Include property condition, key features, renovation needs, ARV, and investment potential</p>
                      </div>

                      {/* Submission Notice */}
                      <div className="bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                        <div className="flex items-start space-x-3">
                          <svg className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                          </svg>
                          <div>
                            <h4 className="text-sm font-medium text-blue-900 dark:text-blue-100">Team Approval Process</h4>
                            <p className="text-sm text-blue-700 dark:text-blue-300 mt-1">
                              Your listing will be reviewed by the team before going live in the marketplace. 
                              You'll be notified once approved.
                            </p>
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex justify-end gap-2 pt-4">
                        <Button 
                          type="button" 
                          variant="outline" 
                          onClick={() => setShowCreateListingDialog(false)}
                          data-testid="button-cancel-listing"
                        >
                          Cancel
                        </Button>
                        <Button 
                          type="submit" 
                          disabled={createListingMutation.isPending}
                          data-testid="button-submit-listing"
                        >
                          {createListingMutation.isPending ? 'Creating...' : 'Create Listing'}
                        </Button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>
              )}
            </div>

            {/* Marketplace Listings Display */}
            <div className="space-y-6">
              {listingsLoading ? (
                <Card>
                  <CardContent className="p-6 text-center">
                    <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                    <p className="text-muted-foreground">Loading marketplace listings...</p>
                  </CardContent>
                </Card>
              ) : marketplaceListings.length === 0 ? (
                <Card>
                  <CardContent className="p-6 text-center">
                    <div className="w-16 h-16 mx-auto mb-4 bg-muted/30 rounded-lg flex items-center justify-center">
                      <svg className="w-8 h-8 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/>
                      </svg>
                    </div>
                    <h3 className="text-lg font-medium text-foreground mb-2">No Properties Listed Yet</h3>
                    <p className="text-muted-foreground mb-4">
                      {isProfessional 
                        ? "Start building your portfolio by creating your first property listing." 
                        : "Check back soon as professionals add new investment opportunities."}
                    </p>
                    {isProfessional && (
                      <Button onClick={() => setShowCreateListingDialog(true)}>
                        Create First Listing
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                  {marketplaceListings.map((listing: any) => (
                    <Card key={listing.id} className="overflow-hidden hover:shadow-lg transition-shadow" data-testid={`card-listing-${listing.id}`}>
                      <CardContent className="p-0">
                        {/* Property Image Placeholder */}
                        <div className="h-48 bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-blue-950 dark:to-indigo-900 flex items-center justify-center">
                          <svg className="w-16 h-16 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2H5a2 2 0 00-2-2z"/>
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m9 22 3-3 3 3"/>
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 9l9-7 9 7"/>
                          </svg>
                        </div>
                        
                        <div className="p-4">
                          {/* Price and Status */}
                          <div className="flex justify-between items-start mb-2">
                            <div className="text-2xl font-bold text-primary">
                              ${parseFloat(listing.askingPrice).toLocaleString()}
                            </div>
                            <Badge 
                              variant={listing.approvalStatus === 'approved' ? 'default' : 'secondary'}
                              className="text-xs"
                            >
                              {listing.approvalStatus}
                            </Badge>
                          </div>
                          
                          {/* Title */}
                          <h3 className="font-semibold text-foreground mb-2 line-clamp-2">
                            {listing.title}
                          </h3>
                          
                          {/* Property Details */}
                          {listing.property && (
                            <div className="text-sm text-muted-foreground mb-2">
                              📍 {listing.property.address}, {listing.property.city}, {listing.property.state} {listing.property.zipCode}
                            </div>
                          )}
                          
                          {/* Property Type */}
                          <div className="text-sm text-muted-foreground mb-3">
                            🏠 {listing.property?.propertyType?.replace('_', ' ') || 'N/A'}
                          </div>
                          
                          {/* Description Preview */}
                          <p className="text-sm text-muted-foreground mb-4 line-clamp-3">
                            {listing.description}
                          </p>
                          
                          {/* Actions */}
                          <div className="flex justify-between items-center">
                            <Button variant="outline" size="sm" data-testid={`button-view-listing-${listing.id}`}>
                              View Details
                            </Button>
                            <div className="text-xs text-muted-foreground">
                              Listed {new Date(listing.createdAt).toLocaleDateString()}
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeSection === 'buyers' && (
          <div>
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-foreground">Buyer Management</h2>
              <Button data-testid="button-add-buyer">
                Add Buyer
              </Button>
            </div>
            <Card>
              <CardContent className="p-6 text-center">
                <p className="text-muted-foreground">Buyer management functionality coming soon...</p>
              </CardContent>
            </Card>
          </div>
        )}

        {activeSection === 'referrals' && (
          <div>
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-foreground">Referral Program</h2>
              <Button data-testid="button-create-referral">
                Create Referral
              </Button>
            </div>
            <Card>
              <CardContent className="p-6 text-center">
                <p className="text-muted-foreground">Referral program functionality coming soon...</p>
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* Lead Detail Modal */}
      <Dialog open={showLeadDetailDialog} onOpenChange={(open) => {
        setShowLeadDetailDialog(open);
        if (!open) {
          setIsEditingLead(false);
          setEditLeadData({});
        }
      }}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex justify-between items-center">
              <DialogTitle>Lead Details - {selectedLead?.ownerName}</DialogTitle>
              {!isEditingLead && (
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setIsEditingLead(true);
                    setEditLeadData({
                      ...selectedLead,
                      ownerName: selectedLead?.ownerName || '',
                      ownerPhone: selectedLead?.ownerPhone || '',
                      ownerEmail: selectedLead?.ownerEmail || '',
                      leadType: selectedLead?.leadType || 'seller_lead'
                    });
                  }}
                  data-testid="button-edit-lead"
                >
                  ✏️ Edit
                </Button>
              )}
            </div>
          </DialogHeader>
          {selectedLead && (
            <div className="space-y-6">
              {/* Contact Information */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Contact Information</h3>
                  <div className="space-y-2">
                    <Label htmlFor="ownerName">Owner Name</Label>
                    <Input 
                      id="ownerName" 
                      value={isEditingLead ? (editLeadData.ownerName ?? selectedLead.ownerName) : selectedLead.ownerName} 
                      readOnly={!isEditingLead}
                      className={!isEditingLead ? "bg-muted" : ""}
                      onChange={(e) => isEditingLead && setEditLeadData(prev => ({...prev, ownerName: e.target.value}))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ownerPhone">Phone</Label>
                    <div className="flex gap-2">
                      <Input 
                        id="ownerPhone" 
                        value={isEditingLead ? (editLeadData.ownerPhone ?? selectedLead.ownerPhone ?? '') : (selectedLead.ownerPhone || 'Not provided')}
                        readOnly={!isEditingLead}
                        className={!isEditingLead ? "bg-muted" : ""}
                        onChange={(e) => isEditingLead && setEditLeadData(prev => ({...prev, ownerPhone: e.target.value}))}
                      />
                      {!isEditingLead && selectedLead.ownerPhone && (
                        <Button 
                          variant="outline" 
                          onClick={() => window.open(`tel:${selectedLead.ownerPhone}`, '_self')}
                        >
                          📞 Call
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ownerEmail">Email</Label>
                    <div className="flex gap-2">
                      <Input 
                        id="ownerEmail" 
                        value={isEditingLead ? (editLeadData.ownerEmail ?? selectedLead.ownerEmail ?? '') : (selectedLead.ownerEmail || 'Not provided')}
                        readOnly={!isEditingLead}
                        className={!isEditingLead ? "bg-muted" : ""}
                        onChange={(e) => isEditingLead && setEditLeadData(prev => ({...prev, ownerEmail: e.target.value}))}
                      />
                      {!isEditingLead && selectedLead.ownerEmail && (
                        <Button 
                          variant="outline" 
                          onClick={() => window.open(`mailto:${selectedLead.ownerEmail}`, '_blank')}
                        >
                          ✉️ Email
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Lead Information */}
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Lead Information</h3>
                  <div className="space-y-2">
                    <Label>Lead Type</Label>
                    {isEditingLead ? (
                      <Select 
                        value={editLeadData.leadType ?? selectedLead.leadType}
                        onValueChange={(value) => setEditLeadData(prev => ({...prev, leadType: value as any}))}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="seller_lead">Seller Lead</SelectItem>
                          <SelectItem value="buyer_lead">Buyer Lead</SelectItem>
                          <SelectItem value="investor_lead">Investor Lead</SelectItem>
                          <SelectItem value="foreclosure">Foreclosure</SelectItem>
                          <SelectItem value="probate">Probate</SelectItem>
                          <SelectItem value="referral">Referral</SelectItem>
                          <SelectItem value="back_taxes">Back Taxes</SelectItem>
                          <SelectItem value="vacant_land">Vacant Land</SelectItem>
                          <SelectItem value="tired_landlord">Tired Landlord</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <Badge variant={getLeadTypeBadgeVariant(selectedLead.leadType)}>
                        {selectedLead.leadType.replace('_', ' ')}
                      </Badge>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>Source</Label>
                    <Input 
                      value={selectedLead.source?.replace('_', ' ') || 'Unknown'} 
                      readOnly 
                      className="bg-muted"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Created</Label>
                    <Input 
                      value={selectedLead.createdAt ? new Date(selectedLead.createdAt).toLocaleDateString() : 'Unknown'} 
                      readOnly 
                      className="bg-muted"
                    />
                  </div>
                </div>
              </div>

              {/* Notes Section */}
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-lg font-semibold">Notes</h3>
                  <Button 
                    variant="outline" 
                    onClick={() => setShowAddNoteDialog(true)}
                  >
                    📝 Add Note
                  </Button>
                </div>
                <div className="bg-muted p-4 rounded-lg min-h-[100px]">
                  <p className="text-sm whitespace-pre-wrap">
                    {selectedLead.notes || 'No notes available.'}
                  </p>
                </div>
              </div>

              {/* Action Tracking */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>CRM Actions</Label>
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <input 
                        type="checkbox" 
                        checked={selectedLead.skipTraced || false} 
                        readOnly 
                      />
                      <span className="text-sm">Skip Traced</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <input 
                        type="checkbox" 
                        checked={selectedLead.compsRan || false} 
                        readOnly 
                      />
                      <span className="text-sm">Comps Run</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <input 
                        type="checkbox" 
                        checked={selectedLead.buyerSourced || false} 
                        readOnly 
                      />
                      <span className="text-sm">Buyer Sourced</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <input 
                        type="checkbox" 
                        checked={selectedLead.buyerMarketing || false} 
                        readOnly 
                      />
                      <span className="text-sm">Buyer Marketing</span>
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Assigned Agent</Label>
                  <Input 
                    value={selectedLead.assignedAgentId || 'Not assigned'} 
                    readOnly 
                    className="bg-muted"
                  />
                </div>
              </div>

              {/* Save/Cancel buttons when editing */}
              {isEditingLead && (
                <div className="flex justify-end gap-2 pt-4 border-t">
                  <Button 
                    variant="outline" 
                    onClick={() => {
                      setIsEditingLead(false);
                      setEditLeadData({});
                    }}
                    data-testid="button-cancel-edit"
                  >
                    Cancel
                  </Button>
                  <Button 
                    onClick={async () => {
                      if (!selectedLead) return;
                      
                      try {
                        const response = await fetch(`/api/leads/${selectedLead.id}`, {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          credentials: 'include',
                          body: JSON.stringify({
                            ownerName: editLeadData.ownerName,
                            ownerPhone: editLeadData.ownerPhone,
                            ownerEmail: editLeadData.ownerEmail,
                            leadType: editLeadData.leadType
                          })
                        });
                        
                        if (response.ok) {
                          toast({
                            title: "Lead Updated",
                            description: "Lead information has been saved successfully"
                          });
                          
                          queryClient.invalidateQueries({ queryKey: ['/api/leads'] });
                          setIsEditingLead(false);
                          setShowLeadDetailDialog(false);
                        } else {
                          throw new Error('Failed to update lead');
                        }
                      } catch (error) {
                        toast({
                          title: "Error",
                          description: "Failed to save lead changes",
                          variant: "destructive"
                        });
                      }
                    }}
                    data-testid="button-save-lead"
                  >
                    💾 Save Changes
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Add Note Modal */}
      <Dialog open={showAddNoteDialog} onOpenChange={setShowAddNoteDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add Note - {selectedLead?.ownerName}</DialogTitle>
          </DialogHeader>
          <form onSubmit={async (e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            const newNote = formData.get('note') as string;
            
            if (!selectedLead || !newNote.trim()) return;
            
            try {
              const existingNotes = selectedLead.notes || '';
              const timestamp = new Date().toLocaleDateString() + ' ' + new Date().toLocaleTimeString();
              const updatedNotes = existingNotes + (existingNotes ? '\n\n' : '') + `[${timestamp}] ${newNote}`;
              
              await fetch(`/api/leads/${selectedLead.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ notes: updatedNotes })
              });
              
              toast({
                title: "Note Added",
                description: "Note successfully added to lead"
              });
              
              queryClient.invalidateQueries({ queryKey: ['/api/leads'] });
              setShowAddNoteDialog(false);
              setShowLeadDetailDialog(false);
            } catch (error) {
              toast({
                title: "Error",
                description: "Failed to add note",
                variant: "destructive"
              });
            }
          }} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="note">Note</Label>
              <Textarea 
                id="note" 
                name="note" 
                placeholder="Enter your note..."
                rows={4}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setShowAddNoteDialog(false)}
              >
                Cancel
              </Button>
              <Button type="submit">
                Add Note
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
