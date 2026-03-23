export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
}

export interface Location {
  id: string;
  name: string;
  slug: string;
}

export interface Profile {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  verified: boolean;
  rating: number;
  total_reviews: number;
  is_dealer: boolean;
  created_at: string;
  whatsapp_number: string | null;
  telegram_username: string | null;
}

export interface ListingImage {
  id: string;
  url: string;
  thumbnail_url: string | null;
  sort_order: number;
}

export interface Conversation {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  last_message: string | null;
  last_message_at: string | null;
  buyer_unread: number;
  seller_unread: number;
  created_at: string;
  // Relations
  listings?: { id: string; title: string; slug: string; primary_image_url: string | null } | null;
  buyer?: { id: string; display_name: string | null; avatar_url: string | null } | null;
  seller?: { id: string; display_name: string | null; avatar_url: string | null } | null;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export interface Listing {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  price: number | null;
  currency: string;
  price_type: 'fixed' | 'negotiable' | 'free' | 'contact';
  condition: string | null;
  status: 'active' | 'sold' | 'draft' | 'expired';
  is_promoted: boolean;
  is_featured: boolean;
  is_urgent: boolean;
  primary_image_url: string | null;
  view_count: number;
  favorite_count: number;
  user_id: string;
  category_id: string;
  created_at: string;
  contact_phone: string | null;
  video_url: string | null;
  // Relations
  categories?: { name: string; slug: string; icon: string | null } | null;
  subcategories?: { name: string; slug: string } | null;
  locations?: { name: string; slug: string } | null;
  profiles?: Profile | null;
  listing_images?: ListingImage[];
}
