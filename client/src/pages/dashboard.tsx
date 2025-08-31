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
      return apiRequest('/api/leads', 'POST', leadData);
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
                              <Badge variant={getStatusBadgeVariant(lead.status)}>
                                {lead.status.replace('_', ' ')}
                              </Badge>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                              {lead.source?.replace('_', ' ') || 'Unknown'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                              <Button variant="ghost" size="sm" data-testid={`button-view-lead-${lead.id}`}>
                                View
                              </Button>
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
              <Button data-testid="button-create-listing">
                Create Listing
              </Button>
            </div>
            <Card>
              <CardContent className="p-6 text-center">
                <p className="text-muted-foreground">Marketplace functionality coming soon...</p>
              </CardContent>
            </Card>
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
    </div>
  );
}
