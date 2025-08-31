import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { MarketplaceListing } from "@shared/schema";

export default function TeamDashboard() {
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [selectedListing, setSelectedListing] = useState<MarketplaceListing | null>(null);
  const [showRejectDialog, setShowRejectDialog] = useState(false);

  // Check if user is team member
  const isTeamMember = (user as any)?.role === 'team';

  // Fetch pending listings for approval
  const { data: pendingListings = [], isLoading: pendingLoading } = useQuery<MarketplaceListing[]>({
    queryKey: ['/api/team/pending-listings'],
    enabled: isAuthenticated && isTeamMember,
    retry: false,
  });

  // Fetch marketplace analytics
  const { data: analytics, isLoading: analyticsLoading } = useQuery<{
    totalListings: number;
    pendingApproval: number;
    approvedThisMonth: number;
    rejectedThisMonth: number;
    totalRevenue: string;
    averagePrice: string;
  }>({
    queryKey: ['/api/team/analytics'],
    enabled: isAuthenticated && isTeamMember,
    retry: false,
  });

  // Approve listing mutation
  const approveMutation = useMutation({
    mutationFn: async (listingId: string) => {
      return apiRequest(`/api/team/listings/${listingId}/approve`, 'POST');
    },
    onSuccess: () => {
      toast({
        title: "Listing Approved",
        description: "The listing is now live on the marketplace.",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/team/pending-listings'] });
      queryClient.invalidateQueries({ queryKey: ['/api/team/analytics'] });
      queryClient.invalidateQueries({ queryKey: ['/api/marketplace'] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to approve listing.",
        variant: "destructive",
      });
    },
  });

  // Reject listing mutation
  const rejectMutation = useMutation({
    mutationFn: async ({ listingId, reason }: { listingId: string; reason: string }) => {
      return apiRequest(`/api/team/listings/${listingId}/reject`, 'POST', { reason });
    },
    onSuccess: () => {
      toast({
        title: "Listing Rejected",
        description: "The seller has been notified of the rejection.",
      });
      setShowRejectDialog(false);
      setSelectedListing(null);
      queryClient.invalidateQueries({ queryKey: ['/api/team/pending-listings'] });
      queryClient.invalidateQueries({ queryKey: ['/api/team/analytics'] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to reject listing.",
        variant: "destructive",
      });
    },
  });

  const handleApprove = (listing: MarketplaceListing) => {
    approveMutation.mutate(listing.id);
  };

  const handleReject = (listing: MarketplaceListing) => {
    setSelectedListing(listing);
    setShowRejectDialog(true);
  };

  const handleRejectSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedListing) return;
    
    const formData = new FormData(e.currentTarget);
    const reason = formData.get('reason') as string;
    
    rejectMutation.mutate({ listingId: selectedListing.id, reason });
  };

  if (!isAuthenticated || !isTeamMember) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="w-full max-w-md mx-4">
          <CardContent className="pt-6 text-center">
            <h1 className="text-2xl font-bold text-foreground mb-4">Access Denied</h1>
            <p className="text-muted-foreground mb-4">
              This dashboard is only available to team members.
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
      {/* Header */}
      <div className="bg-card border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Team Dashboard</h1>
            <p className="text-muted-foreground">Manage marketplace listings and view analytics</p>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <Tabs defaultValue="analytics" className="space-y-6">
          <TabsList>
            <TabsTrigger value="analytics" data-testid="tab-analytics">Analytics</TabsTrigger>
            <TabsTrigger value="pending" data-testid="tab-pending">
              Pending Approval {pendingListings.length > 0 && (
                <Badge variant="destructive" className="ml-2" data-testid="badge-pending-count">
                  {pendingListings.length}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="analytics" className="space-y-6">
            {analyticsLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <Card key={i} className="animate-pulse">
                    <CardContent className="p-6">
                      <div className="h-4 bg-muted rounded mb-2"></div>
                      <div className="h-8 bg-muted rounded"></div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : analytics ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm font-medium text-muted-foreground">Total Listings</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold" data-testid="stat-total-listings">
                      {analytics.totalListings}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm font-medium text-muted-foreground">Pending Approval</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold text-orange-600" data-testid="stat-pending-approval">
                      {analytics.pendingApproval}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm font-medium text-muted-foreground">Approved This Month</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold text-green-600" data-testid="stat-approved-month">
                      {analytics.approvedThisMonth}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm font-medium text-muted-foreground">Rejected This Month</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold text-red-600" data-testid="stat-rejected-month">
                      {analytics.rejectedThisMonth}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm font-medium text-muted-foreground">Total Revenue</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold" data-testid="stat-total-revenue">
                      {analytics.totalRevenue}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm font-medium text-muted-foreground">Average Price</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold" data-testid="stat-average-price">
                      {analytics.averagePrice}
                    </div>
                  </CardContent>
                </Card>
              </div>
            ) : (
              <div className="text-center py-12">
                <p className="text-muted-foreground">Failed to load analytics.</p>
              </div>
            )}
          </TabsContent>

          <TabsContent value="pending" className="space-y-6">
            {pendingLoading ? (
              <div className="grid grid-cols-1 gap-4">
                {[1, 2, 3].map((i) => (
                  <Card key={i} className="animate-pulse">
                    <CardContent className="p-6">
                      <div className="h-4 bg-muted rounded mb-2"></div>
                      <div className="h-4 bg-muted rounded mb-4 w-3/4"></div>
                      <div className="h-8 bg-muted rounded w-32"></div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : pendingListings.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-muted-foreground text-lg">No listings pending approval.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6" data-testid="pending-listings">
                {pendingListings.map((listing) => (
                  <Card key={listing.id} data-testid={`pending-listing-${listing.id}`}>
                    <CardHeader>
                      <div className="flex justify-between items-start">
                        <div>
                          <CardTitle data-testid="text-listing-title">{listing.title}</CardTitle>
                          <div className="text-2xl font-bold text-primary mt-2" data-testid="text-asking-price">
                            ${Number(listing.askingPrice).toLocaleString()}
                          </div>
                        </div>
                        <Badge variant="outline" data-testid="badge-pending">Pending</Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <p className="text-muted-foreground mb-4" data-testid="text-description">
                        {listing.description}
                      </p>
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-muted-foreground" data-testid="text-submitted-date">
                          Submitted {listing.createdAt ? new Date(listing.createdAt).toLocaleDateString() : 'Unknown'}
                        </span>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleReject(listing)}
                            disabled={rejectMutation.isPending}
                            data-testid="button-reject"
                          >
                            Reject
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => handleApprove(listing)}
                            disabled={approveMutation.isPending}
                            data-testid="button-approve"
                          >
                            {approveMutation.isPending ? 'Approving...' : 'Approve'}
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Reject Dialog */}
      <Dialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Listing</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRejectSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="reason">Reason for rejection</Label>
              <Textarea
                id="reason"
                name="reason"
                placeholder="Please provide a reason for rejecting this listing..."
                required
                data-testid="textarea-reject-reason"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setShowRejectDialog(false)}
                data-testid="button-cancel-reject"
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                variant="destructive"
                disabled={rejectMutation.isPending}
                data-testid="button-confirm-reject"
              >
                {rejectMutation.isPending ? 'Rejecting...' : 'Reject Listing'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}