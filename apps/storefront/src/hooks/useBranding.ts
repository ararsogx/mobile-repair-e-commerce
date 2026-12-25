import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/services/api';
import { BRANDING_DEFAULTS } from '@/config/branding';

export interface BrandingConfig {
  companyName: string;
  tagline: string;
  announcement: string;
  supportEmail: string;
  supportPhone: string;
  address: string;
  hours: string;
  currency: string;
  logoUrl?: string;
}

export function useBranding(): BrandingConfig {
  const { data } = useQuery({
    queryKey: ['branding'],
    queryFn: async () => (await apiRequest<Partial<BrandingConfig>>('/settings/branding')).data,
    staleTime: 60_000,
    retry: false,
  });

  return {
    ...BRANDING_DEFAULTS,
    ...(data || {}),
  };
}
