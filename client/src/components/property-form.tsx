import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { AddressAutocomplete } from "./address-autocomplete";

const formSchema = z.object({
  address: z.string().min(1, "Address is required"),
  city: z.string().min(1, "City is required"),
  state: z.string().min(1, "State is required"),
  zipCode: z.string().min(5, "ZIP code is required"),
  propertyType: z.enum(['single_family', 'townhouse', 'condo', 'multi_family', 'vacant_land']),
  condition: z.enum(['excellent', 'good', 'fair', 'needs_work', 'major_repairs']),
  ownerName: z.string().min(1, "Name is required"),
  ownerPhone: z.string().optional(),
  ownerEmail: z.string().email("Valid email is required"),
  desiredPrice: z.string().optional(),
  timeline: z.enum(['asap', '30days', '90days', 'flexible']),
});

type FormData = z.infer<typeof formSchema>;

export function PropertyForm() {
  const { toast } = useToast();
  const [isSubmitted, setIsSubmitted] = useState(false);

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      address: "",
      city: "",
      state: "",
      zipCode: "",
      propertyType: "single_family",
      condition: "good",
      ownerName: "",
      ownerPhone: "",
      ownerEmail: "",
      desiredPrice: "",
      timeline: "30days",
    },
  });

  const submitPropertyMutation = useMutation({
    mutationFn: async (data: FormData) => {
      const submitData = {
        ...data,
        desiredPrice: data.desiredPrice ? parseFloat(data.desiredPrice.replace(/[^0-9.-]+/g, "")) : undefined,
      };
      
      const response = await apiRequest("POST", "/api/properties/submit", submitData);
      return response.json();
    },
    onSuccess: () => {
      setIsSubmitted(true);
      toast({
        title: "Property Submitted Successfully!",
        description: "We'll contact you within 24 hours with a fair cash offer.",
      });
    },
    onError: (error) => {
      console.error("Property submission error:", error);
      toast({
        title: "Submission Failed",
        description: "Please try again or contact support if the problem persists.",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: FormData) => {
    submitPropertyMutation.mutate(data);
  };

  const handleAddressSelect = (addressData: { address: string; city: string; state: string; zipCode: string }) => {
    form.setValue("address", addressData.address);
    form.setValue("city", addressData.city);
    form.setValue("state", addressData.state);
    form.setValue("zipCode", addressData.zipCode);
  };

  if (isSubmitted) {
    return (
      <div className="text-center py-8">
        <div className="w-16 h-16 bg-secondary/10 rounded-full flex items-center justify-center mx-auto mb-6">
          <svg className="w-8 h-8 text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"/>
          </svg>
        </div>
        <h3 className="text-2xl font-bold text-foreground mb-4">Thank You!</h3>
        <p className="text-muted-foreground mb-6">
          Your property information has been submitted successfully. Our team will review your submission and contact you within 24 hours with a fair cash offer.
        </p>
        <div className="bg-muted/50 rounded-lg p-6 max-w-md mx-auto">
          <h4 className="font-semibold text-foreground mb-2">What happens next?</h4>
          <ul className="text-sm text-muted-foreground space-y-2 text-left">
            <li>✓ Property analysis and valuation</li>
            <li>✓ Market comparison research</li>
            <li>✓ Fair cash offer calculation</li>
            <li>✓ Personal consultation call</li>
          </ul>
        </div>
      </div>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6" data-testid="form-property-submission">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="md:col-span-2">
            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Property Address</FormLabel>
                  <FormControl>
                    <AddressAutocomplete
                      value={field.value}
                      onSelect={handleAddressSelect}
                      placeholder="123 Main Street, City, State ZIP"
                      data-testid="input-address"
                    />
                  </FormControl>
                  <p className="text-xs text-muted-foreground">We'll auto-populate property details</p>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="city"
            render={({ field }) => (
              <FormItem>
                <FormLabel>City</FormLabel>
                <FormControl>
                  <Input {...field} data-testid="input-city" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="state"
            render={({ field }) => (
              <FormItem>
                <FormLabel>State</FormLabel>
                <FormControl>
                  <Input {...field} data-testid="input-state" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="zipCode"
            render={({ field }) => (
              <FormItem>
                <FormLabel>ZIP Code</FormLabel>
                <FormControl>
                  <Input {...field} data-testid="input-zip" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="propertyType"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Property Type</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger data-testid="select-property-type">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="single_family">Single Family Home</SelectItem>
                    <SelectItem value="townhouse">Townhouse</SelectItem>
                    <SelectItem value="condo">Condo</SelectItem>
                    <SelectItem value="multi_family">Multi-Family</SelectItem>
                    <SelectItem value="vacant_land">Vacant Land</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="condition"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Property Condition</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger data-testid="select-condition">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="excellent">Excellent</SelectItem>
                    <SelectItem value="good">Good</SelectItem>
                    <SelectItem value="fair">Fair</SelectItem>
                    <SelectItem value="needs_work">Needs Work</SelectItem>
                    <SelectItem value="major_repairs">Major Repairs Needed</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="ownerName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Your Name</FormLabel>
                <FormControl>
                  <Input {...field} data-testid="input-owner-name" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="ownerPhone"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Phone Number</FormLabel>
                <FormControl>
                  <Input {...field} type="tel" placeholder="(555) 123-4567" data-testid="input-phone" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="ownerEmail"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email Address</FormLabel>
                <FormControl>
                  <Input {...field} type="email" data-testid="input-email" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="desiredPrice"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Desired Sale Price (Optional)</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="$250,000" data-testid="input-desired-price" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="md:col-span-2">
            <FormField
              control={form.control}
              name="timeline"
              render={({ field }) => (
                <FormItem className="space-y-3">
                  <FormLabel>Timeline to Sell</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                      className="grid grid-cols-2 md:grid-cols-4 gap-3"
                      data-testid="radio-timeline"
                    >
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="asap" id="asap" />
                        <Label htmlFor="asap" className="cursor-pointer">ASAP</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="30days" id="30days" />
                        <Label htmlFor="30days" className="cursor-pointer">30 Days</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="90days" id="90days" />
                        <Label htmlFor="90days" className="cursor-pointer">90 Days</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="flexible" id="flexible" />
                        <Label htmlFor="flexible" className="cursor-pointer">Flexible</Label>
                      </div>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        <div className="border-t border-border pt-6">
          <Button
            type="submit"
            className="w-full bg-secondary text-secondary-foreground hover:bg-secondary/90 py-4 text-lg font-semibold transform hover:scale-[1.02] transition-all"
            disabled={submitPropertyMutation.isPending}
            data-testid="button-submit-property"
          >
            {submitPropertyMutation.isPending ? (
              <>
                <div className="w-4 h-4 border-2 border-secondary-foreground border-t-transparent rounded-full animate-spin mr-2"></div>
                Submitting...
              </>
            ) : (
              "Get My Free Cash Offer"
            )}
          </Button>
          <p className="text-xs text-muted-foreground text-center mt-3">
            No obligation. We'll contact you within 24 hours with a fair cash offer.
          </p>
        </div>
      </form>
    </Form>
  );
}
