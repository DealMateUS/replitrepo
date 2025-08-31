import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { MarketplaceListing } from "@shared/schema";

export default function Marketplace() {
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [priceFilter, setPriceFilter] = useState('all');
  const [showPostDialog, setShowPostDialog] = useState(false);

  // Check if user is a professional who can post deals
  const isProfessional = (user as any)?.role === 'agent' || (user as any)?.role === 'wholesaler';

  // Fetch marketplace listings (only approved ones for public view)
  const { data: listings = [], isLoading } = useQuery<MarketplaceListing[]>({
    queryKey: ['/api/marketplace'],
    retry: false,
  });

  // Post new deal mutation
  const postDealMutation = useMutation({
    mutationFn: async (dealData: {
      title: string;
      description: string;
      askingPrice: number;
      propertyType: string;
      address: string;
      city: string;
      state: string;
      zipCode: string;
    }) => {
      return apiRequest('/api/marketplace', 'POST', dealData);
    },
    onSuccess: () => {
      toast({
        title: "Deal Posted",
        description: "Your deal has been submitted for approval and will be reviewed by our team.",
      });
      setShowPostDialog(false);
      queryClient.invalidateQueries({ queryKey: ['/api/marketplace'] });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to post deal. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Filter listings based on search and price
  const filteredListings = listings.filter((listing) => {
    const matchesSearch = !searchQuery || 
      listing.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      listing.description?.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesPrice = priceFilter === 'all' || 
      (priceFilter === 'under100k' && Number(listing.askingPrice) < 100000) ||
      (priceFilter === 'under250k' && Number(listing.askingPrice) < 250000) ||
      (priceFilter === 'under500k' && Number(listing.askingPrice) < 500000) ||
      (priceFilter === 'over500k' && Number(listing.askingPrice) >= 500000);
    
    return matchesSearch && matchesPrice;
  });

  const handlePostDeal = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    const dealData = {
      title: formData.get('title') as string,
      description: formData.get('description') as string,
      askingPrice: Number(formData.get('askingPrice')),
      propertyType: formData.get('propertyType') as string,
      address: formData.get('address') as string,
      city: formData.get('city') as string,
      state: formData.get('state') as string,
      zipCode: formData.get('zipCode') as string,
    };

    postDealMutation.mutate(dealData);
  };

  return (
    <div className="min-h-screen bg-muted/20">
      {/* Header */}
      <div className="bg-card border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-foreground">Marketplace</h1>
              <p className="text-muted-foreground">Browse investment opportunities and wholesale deals</p>
            </div>
            
            {isProfessional && (
              <Dialog open={showPostDialog} onOpenChange={setShowPostDialog}>
                <DialogTrigger asChild>
                  <Button data-testid="button-post-deal">
                    Post New Deal
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl">
                  <DialogHeader>
                    <DialogTitle>Post New Deal</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handlePostDeal} className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="title">Deal Title</Label>
                        <Input 
                          id="title" 
                          name="title" 
                          placeholder="e.g., Fix & Flip Opportunity" 
                          required 
                          data-testid="input-deal-title"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="askingPrice">Asking Price</Label>
                        <Input 
                          id="askingPrice" 
                          name="askingPrice" 
                          type="number" 
                          placeholder="125000" 
                          required 
                          data-testid="input-asking-price"
                        />
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="description">Description</Label>
                      <Textarea 
                        id="description" 
                        name="description" 
                        placeholder="Describe the property, condition, potential, etc."
                        rows={3}
                        data-testid="textarea-description"
                      />
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="propertyType">Property Type</Label>
                        <Select name="propertyType" required>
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
                        <Label htmlFor="address">Address</Label>
                        <Input 
                          id="address" 
                          name="address" 
                          placeholder="123 Main St" 
                          required 
                          data-testid="input-address"
                        />
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="city">City</Label>
                        <Input 
                          id="city" 
                          name="city" 
                          placeholder="City" 
                          required 
                          data-testid="input-city"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="state">State</Label>
                        <Input 
                          id="state" 
                          name="state" 
                          placeholder="State" 
                          required 
                          data-testid="input-state"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="zipCode">Zip Code</Label>
                        <Input 
                          id="zipCode" 
                          name="zipCode" 
                          placeholder="12345" 
                          required 
                          data-testid="input-zip-code"
                        />
                      </div>
                    </div>
                    
                    <div className="flex justify-end gap-2 pt-4">
                      <Button 
                        type="button" 
                        variant="outline" 
                        onClick={() => setShowPostDialog(false)}
                        data-testid="button-cancel"
                      >
                        Cancel
                      </Button>
                      <Button 
                        type="submit" 
                        disabled={postDealMutation.isPending}
                        data-testid="button-submit-deal"
                      >
                        {postDealMutation.isPending ? 'Posting...' : 'Submit for Approval'}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            )}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex gap-4 mb-6">
          <Input
            placeholder="Search deals..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="max-w-md"
            data-testid="input-search-deals"
          />
          <Select value={priceFilter} onValueChange={setPriceFilter}>
            <SelectTrigger className="w-48" data-testid="select-price-filter">
              <SelectValue placeholder="Price range" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Prices</SelectItem>
              <SelectItem value="under100k">Under $100k</SelectItem>
              <SelectItem value="under250k">Under $250k</SelectItem>
              <SelectItem value="under500k">Under $500k</SelectItem>
              <SelectItem value="over500k">$500k+</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Listings Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Card key={i} className="animate-pulse">
                <CardContent className="p-6">
                  <div className="h-4 bg-muted rounded mb-2"></div>
                  <div className="h-4 bg-muted rounded mb-4 w-3/4"></div>
                  <div className="h-8 bg-muted rounded"></div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : filteredListings.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-muted-foreground text-lg">No deals available at the moment.</p>
            {isProfessional && (
              <p className="text-muted-foreground mt-2">Be the first to post a deal!</p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" data-testid="listings-grid">
            {filteredListings.map((listing) => (
              <Card key={listing.id} className="hover:shadow-lg transition-shadow" data-testid={`listing-${listing.id}`}>
                <CardHeader>
                  <div className="flex justify-between items-start">
                    <CardTitle className="text-lg" data-testid="text-listing-title">{listing.title}</CardTitle>
                    {listing.isPremium && (
                      <Badge variant="secondary" data-testid="badge-premium">Premium</Badge>
                    )}
                  </div>
                  <div className="text-2xl font-bold text-primary" data-testid="text-asking-price">
                    ${Number(listing.askingPrice).toLocaleString()}
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground mb-4" data-testid="text-description">
                    {listing.description}
                  </p>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground" data-testid="text-listing-date">
                      Posted {listing.createdAt ? new Date(listing.createdAt).toLocaleDateString() : 'Unknown'}
                    </span>
                    <Button variant="outline" size="sm" data-testid="button-view-details">
                      View Details
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}