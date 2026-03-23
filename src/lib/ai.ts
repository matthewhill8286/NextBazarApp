import { supabase } from '@/lib/supabase';

export interface AutofillResult {
  title: string;
  description: string;
  category_slug: string;
  category_id: string | null;
  category_name: string | null;
  condition: string;
  suggested_price: number | null;
  price_confidence: 'high' | 'medium' | 'low';
}

export interface PricingResult {
  suggested_price: number;
  price_low: number;
  price_high: number;
  confidence: 'high' | 'medium' | 'low';
  reasoning: string;
  tips: string[];
  market_summary: string;
  market: {
    similar_count: number;
    avg_price: number | null;
    min_price: number | null;
    max_price: number | null;
  };
}

export async function aiAutofill(imageUrl: string): Promise<AutofillResult> {
  const { data, error } = await supabase.functions.invoke('ai-autofill', {
    body: { imageUrl },
  });
  if (error) throw error;
  return data as AutofillResult;
}

export async function aiDescribe(params: {
  title: string;
  category?: string;
  condition?: string;
  price?: string;
  imageUrl?: string;
}): Promise<{ description: string }> {
  const { data, error } = await supabase.functions.invoke('ai-describe', {
    body: params,
  });
  if (error) throw error;
  return data as { description: string };
}

export async function aiPricing(params: {
  title: string;
  categoryId?: string;
  condition?: string;
}): Promise<PricingResult> {
  const { data, error } = await supabase.functions.invoke('ai-pricing', {
    body: params,
  });
  if (error) throw error;
  return data as PricingResult;
}
