import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: Platform.OS !== "web",
    // On web, Supabase can detect the session from the URL hash/query after OAuth redirect.
    // On native, we handle the callback manually via expo-web-browser, so this must be false.
    detectSessionInUrl: Platform.OS === "web",
  },
});

export const LISTING_SELECT = `
  *,
  categories(name, slug, icon),
  locations(name, slug),
  listing_images(id, url, thumbnail_url, sort_order)
`;

export const LISTING_DETAIL_SELECT = `
  *,
  categories(name, slug, icon),
  subcategories(name, slug),
  locations(name, slug),
  profiles!listings_user_id_fkey(id, display_name, avatar_url, verified, rating, total_reviews, is_dealer, created_at, whatsapp_number, telegram_username),
  listing_images(id, url, thumbnail_url, sort_order)
`;
