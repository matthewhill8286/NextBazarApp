import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Linking,
  Dimensions,
  ActivityIndicator,
  Alert,
  Share,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { supabase, LISTING_DETAIL_SELECT, LISTING_SELECT } from '@/lib/supabase';
import { colors, spacing, radius, typography, shadow } from '@/constants/theme';
import { formatPrice, formatDate, timeAgo, conditionLabel } from '@/lib/format';
import { useFavorites } from '@/lib/favorites-context';
import { useAuth } from '@/lib/auth-context';
import ListingCard from '@/components/ListingCard';
import type { Listing } from '@/lib/types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GALLERY_HEIGHT = Math.round(SCREEN_WIDTH * (3 / 4));

// ─── Image carousel ────────────────────────────────────────────────────────

function ImageGallery({ images, title }: { images: { url: string }[]; title: string }) {
  const [activeIndex, setActiveIndex] = useState(0);

  if (images.length === 0) {
    return (
      <View style={[galleryStyles.container, galleryStyles.placeholder]}>
        <Text style={galleryStyles.placeholderIcon}>🖼️</Text>
      </View>
    );
  }

  return (
    <View style={galleryStyles.container}>
      <FlatList
        data={images}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(_, i) => String(i)}
        onScroll={(e) => {
          const index = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
          setActiveIndex(index);
        }}
        scrollEventThrottle={16}
        renderItem={({ item }) => (
          <Image
            source={{ uri: item.url }}
            style={galleryStyles.image}
            contentFit="cover"
            transition={200}
          />
        )}
      />
      {images.length > 1 && (
        <View style={galleryStyles.dots}>
          {images.map((_, i) => (
            <View key={i} style={[galleryStyles.dot, i === activeIndex && galleryStyles.dotActive]} />
          ))}
        </View>
      )}
      {images.length > 1 && (
        <View style={galleryStyles.counter}>
          <Text style={galleryStyles.counterText}>{activeIndex + 1} / {images.length}</Text>
        </View>
      )}
    </View>
  );
}

const galleryStyles = StyleSheet.create({
  container: { width: SCREEN_WIDTH, height: GALLERY_HEIGHT, backgroundColor: colors.border },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  placeholderIcon: { fontSize: 48 },
  image: { width: SCREEN_WIDTH, height: GALLERY_HEIGHT },
  dots: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
  dotActive: {
    backgroundColor: '#fff',
    width: 18,
  },
  counter: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  counterText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
});

// ─── Detail cell ────────────────────────────────────────────────────────────

function DetailCell({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={detailStyles.cell}>
      <Text style={detailStyles.cellIcon}>{icon}</Text>
      <View>
        <Text style={detailStyles.cellLabel}>{label}</Text>
        <Text style={detailStyles.cellValue}>{value}</Text>
      </View>
    </View>
  );
}

const detailStyles = StyleSheet.create({
  cell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
    flex: 1,
  },
  cellIcon: { fontSize: 18 },
  cellLabel: { fontSize: typography.xs, color: colors.textMuted, fontWeight: '500' },
  cellValue: { fontSize: typography.sm, fontWeight: '700', color: colors.text },
});

// ─── Star rating ─────────────────────────────────────────────────────────────

function Stars({ rating }: { rating: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons
          key={i}
          name={i <= Math.round(rating) ? 'star' : 'star-outline'}
          size={13}
          color="#f59e0b"
        />
      ))}
    </View>
  );
}

// ─── Main screen ─────────────────────────────────────────────────────────────

export default function ListingDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { isSaved, toggle } = useFavorites();
  const { user } = useAuth();
  const [listing, setListing] = useState<Listing | null>(null);
  const [related, setRelated] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from('listings')
        .select(LISTING_DETAIL_SELECT)
        .eq('slug', slug)
        .single();

      if (error || !data) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      setListing(data);

      // Increment view count (fire-and-forget)
      supabase
        .from('listings')
        .update({ view_count: (data.view_count || 0) + 1 })
        .eq('id', data.id)
        .then();

      // Fetch related
      const { data: rel } = await supabase
        .from('listings')
        .select(LISTING_SELECT)
        .eq('status', 'active')
        .eq('category_id', data.category_id)
        .neq('id', data.id)
        .order('created_at', { ascending: false })
        .limit(4);

      setRelated(rel ?? []);
      setLoading(false);
    }
    load();
  }, [slug]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (notFound || !listing) {
    return (
      <View style={styles.center}>
        <Text style={{ fontSize: 48, marginBottom: spacing.lg }}>🔍</Text>
        <Text style={styles.notFoundTitle}>Listing not found</Text>
        <Text style={styles.notFoundSub}>This listing may have been removed.</Text>
        <TouchableOpacity style={styles.browseBtn} onPress={() => router.back()}>
          <Text style={styles.browseBtnText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isOwner = !!user && user.id === listing.user_id;
  const profile = listing.profiles;
  const images = listing.listing_images
    ? [...listing.listing_images].sort((a, b) => a.sort_order - b.sort_order)
    : listing.primary_image_url
      ? [{ url: listing.primary_image_url }]
      : [];

  function handleWhatsApp() {
    if (!profile?.whatsapp_number) return;
    const num = profile.whatsapp_number.replace(/\D/g, '');
    Linking.openURL(`https://wa.me/${num}?text=Hi, I'm interested in your listing: ${listing!.title}`);
  }

  function handlePhone() {
    if (!listing!.contact_phone) return;
    Linking.openURL(`tel:${listing!.contact_phone}`);
  }

  function handleTelegram() {
    if (!profile?.telegram_username) return;
    Linking.openURL(`https://t.me/${profile.telegram_username}`);
  }

  async function handleMessage() {
    if (!user) {
      Alert.alert('Sign in required', 'Please sign in to send a message to the seller.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign in', onPress: () => router.push('/auth/login') },
      ]);
      return;
    }

    // Find or create a conversation for this listing + buyer
    const { data: existing } = await supabase
      .from('conversations')
      .select('id')
      .eq('listing_id', listing!.id)
      .eq('buyer_id', user.id)
      .maybeSingle();

    if (existing?.id) {
      router.push(`/messages/${existing.id}` as any);
      return;
    }

    // Create new conversation
    const { data: created, error } = await supabase
      .from('conversations')
      .insert({
        listing_id: listing!.id,
        buyer_id: user.id,
        seller_id: listing!.user_id,
      })
      .select('id')
      .single();

    if (error || !created) {
      Alert.alert('Error', 'Could not start conversation. Please try again.');
      return;
    }

    router.push(`/messages/${created.id}` as any);
  }

  function handleShare() {
    Share.share({
      title: listing!.title,
      message: `Check out this listing on Bazaar: ${listing!.title} — ${formatPrice(listing!.price, listing!.currency)}`,
    });
  }

  function handleEdit() {
    router.push(`/post/edit/${listing!.id}` as any);
  }

  async function handleMarkSold() {
    const newStatus = listing!.status === 'sold' ? 'active' : 'sold';
    const label = newStatus === 'sold' ? 'Mark as Sold' : 'Re-activate Listing';
    const message = newStatus === 'sold'
      ? 'Mark this listing as sold? It will no longer appear in search results.'
      : 'Re-activate this listing? It will appear in search results again.';

    Alert.alert(label, message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: newStatus === 'sold' ? 'Mark Sold' : 'Re-activate',
        style: newStatus === 'sold' ? 'destructive' : 'default',
        onPress: async () => {
          await supabase.from('listings').update({ status: newStatus }).eq('id', listing!.id);
          setListing((prev) => prev ? { ...prev, status: newStatus } : prev);
        },
      },
    ]);
  }

  async function handleDelete() {
    Alert.alert(
      'Delete Listing',
      'This will permanently delete your listing and cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await supabase.from('listings').delete().eq('id', listing!.id);
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/(tabs)' as any);
            }
          },
        },
      ],
    );
  }

  return (
    <ScrollView
      style={styles.scroll}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: spacing.xxxl * 2 }}
    >
      {/* Gallery */}
      <ImageGallery images={images} title={listing.title} />

      <View style={styles.body}>
        {/* ─── Title card ─── */}
        <View style={styles.card}>
          {/* Status / promo badges */}
          <View style={styles.badgeRow}>
            {listing.status === 'sold' && (
              <View style={[styles.badge, { backgroundColor: '#111827' }]}>
                <Text style={styles.badgeText}>SOLD</Text>
              </View>
            )}
            {listing.is_promoted && (
              <View style={[styles.badge, { backgroundColor: colors.amber }]}>
                <Text style={styles.badgeText}>Featured</Text>
              </View>
            )}
            {listing.is_urgent && (
              <View style={[styles.badge, { backgroundColor: colors.red }]}>
                <Text style={styles.badgeText}>Urgent</Text>
              </View>
            )}
            {listing.price_type === 'negotiable' && (
              <View style={[styles.badge, { backgroundColor: colors.green }]}>
                <Text style={styles.badgeText}>Negotiable</Text>
              </View>
            )}
            {listing.price_type === 'free' && (
              <View style={[styles.badge, { backgroundColor: colors.green }]}>
                <Text style={styles.badgeText}>Free</Text>
              </View>
            )}
            {listing.condition && (
              <View style={[styles.badge, { backgroundColor: colors.primaryLight, borderWidth: 1, borderColor: colors.primaryMid }]}>
                <Text style={[styles.badgeText, { color: colors.primary }]}>{conditionLabel(listing.condition)}</Text>
              </View>
            )}
          </View>

          <Text style={styles.title}>{listing.title}</Text>

          <Text style={styles.price}>{formatPrice(listing.price, listing.currency)}</Text>

          {/* Action row — owner vs visitor */}
          <View style={styles.actionRow}>
            {isOwner ? (
              <>
                <TouchableOpacity style={styles.actionBtn} onPress={handleEdit} activeOpacity={0.8}>
                  <Ionicons name="pencil-outline" size={17} color={colors.textSecondary} />
                  <Text style={styles.actionBtnText}>Edit</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionBtn, listing.status === 'sold' && styles.actionBtnSold]}
                  onPress={handleMarkSold}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={listing.status === 'sold' ? 'refresh-outline' : 'checkmark-circle-outline'}
                    size={17}
                    color={listing.status === 'sold' ? colors.green : colors.textSecondary}
                  />
                  <Text style={[styles.actionBtnText, listing.status === 'sold' && { color: colors.green }]}>
                    {listing.status === 'sold' ? 'Re-activate' : 'Mark Sold'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity style={[styles.actionBtn, styles.actionBtnDanger]} onPress={handleDelete} activeOpacity={0.8}>
                  <Ionicons name="trash-outline" size={17} color={colors.red} />
                  <Text style={[styles.actionBtnText, { color: colors.red }]}>Delete</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <TouchableOpacity
                  style={[styles.actionBtn, isSaved(listing.id) && styles.actionBtnActive]}
                  onPress={() => toggle(listing.id)}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={isSaved(listing.id) ? 'heart' : 'heart-outline'}
                    size={17}
                    color={isSaved(listing.id) ? colors.red : colors.textSecondary}
                  />
                  <Text style={[styles.actionBtnText, isSaved(listing.id) && styles.actionBtnTextActive]}>
                    {isSaved(listing.id) ? 'Saved' : 'Save'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.actionBtn} onPress={handleShare} activeOpacity={0.8}>
                  <Ionicons name="share-outline" size={17} color={colors.textSecondary} />
                  <Text style={styles.actionBtnText}>Share</Text>
                </TouchableOpacity>
              </>
            )}
          </View>

          <View style={styles.metaRow}>
            {listing.locations?.name && (
              <View style={styles.metaItem}>
                <Ionicons name="location-outline" size={14} color={colors.textMuted} />
                <Text style={styles.metaText}>{listing.locations.name}</Text>
              </View>
            )}
            <View style={styles.metaItem}>
              <Ionicons name="time-outline" size={14} color={colors.textMuted} />
              <Text style={styles.metaText}>{timeAgo(listing.created_at)}</Text>
            </View>
            <View style={styles.metaItem}>
              <Ionicons name="eye-outline" size={14} color={colors.textMuted} />
              <Text style={styles.metaText}>{listing.view_count ?? 0} views</Text>
            </View>
          </View>
        </View>

        {/* ─── Details grid ─── */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Details</Text>
          <View style={styles.detailGrid}>
            <View style={styles.detailRow}>
              <DetailCell icon="🏷️" label="Category" value={listing.categories?.name ?? '—'} />
              {listing.condition && (
                <DetailCell icon="📦" label="Condition" value={conditionLabel(listing.condition)} />
              )}
            </View>
            <View style={styles.detailRow}>
              <DetailCell icon="📍" label="Location" value={listing.locations?.name ?? 'Cyprus'} />
              <DetailCell icon="📅" label="Posted" value={formatDate(listing.created_at)} />
            </View>
          </View>
        </View>

        {/* ─── Description ─── */}
        {listing.description && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Description</Text>
            <Text style={styles.description}>{listing.description}</Text>
          </View>
        )}

        {/* ─── Seller card ─── */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Seller</Text>
          <View style={styles.sellerRow}>
            <View style={styles.avatar}>
              {profile?.avatar_url ? (
                <Image source={{ uri: profile.avatar_url }} style={styles.avatarImg} contentFit="cover" />
              ) : (
                <Text style={styles.avatarInitial}>
                  {(profile?.display_name ?? 'U')[0].toUpperCase()}
                </Text>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Text style={styles.sellerName} numberOfLines={1}>
                  {profile?.display_name ?? 'Seller'}
                </Text>
                {profile?.verified && (
                  <Ionicons name="shield-checkmark" size={14} color={colors.primary} />
                )}
                {profile?.is_dealer && (
                  <View style={styles.proBadge}>
                    <Text style={styles.proText}>PRO</Text>
                  </View>
                )}
              </View>
              {!!profile?.rating && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}>
                  <Stars rating={profile.rating} />
                  <Text style={styles.ratingText}>
                    {profile.rating} ({profile.total_reviews})
                  </Text>
                </View>
              )}
              {profile?.created_at && (
                <Text style={styles.memberSince}>
                  Member since {new Date(profile.created_at).getFullYear()}
                </Text>
              )}
            </View>
          </View>

          {/* Contact buttons */}
          <View style={styles.contactButtons}>
            <TouchableOpacity
              style={styles.msgBtn}
              onPress={handleMessage}
              activeOpacity={0.85}
            >
              <Ionicons name="chatbubble-outline" size={16} color={colors.primary} />
              <Text style={styles.msgBtnText}>Send Message</Text>
            </TouchableOpacity>

            {profile?.whatsapp_number && (
              <TouchableOpacity
                style={styles.whatsappBtn}
                onPress={handleWhatsApp}
                activeOpacity={0.85}
              >
                <Ionicons name="logo-whatsapp" size={16} color="#25d366" />
                <Text style={styles.whatsappBtnText}>WhatsApp</Text>
              </TouchableOpacity>
            )}

            {profile?.telegram_username && (
              <TouchableOpacity
                style={styles.telegramBtn}
                onPress={handleTelegram}
                activeOpacity={0.85}
              >
                <Ionicons name="paper-plane-outline" size={16} color="#2AABEE" />
                <Text style={styles.telegramBtnText}>Telegram</Text>
              </TouchableOpacity>
            )}

            {listing.contact_phone && !profile?.whatsapp_number && (
              <TouchableOpacity
                style={styles.phoneBtn}
                onPress={handlePhone}
                activeOpacity={0.85}
              >
                <Ionicons name="call-outline" size={16} color={colors.green} />
                <Text style={styles.phoneBtnText}>Call Seller</Text>
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            style={styles.profileLink}
            onPress={() => router.push(`/profile/${listing.user_id}` as any)}
          >
            <Text style={styles.profileLinkText}>View seller profile</Text>
            <Ionicons name="chevron-forward" size={14} color={colors.primary} />
          </TouchableOpacity>
        </View>

        {/* ─── Safety tips ─── */}
        <View style={[styles.card, styles.safetyCard]}>
          <Text style={styles.safetyTitle}>🛡️ Safety Tips</Text>
          {[
            'Meet in a public place for the exchange',
            'Check the item thoroughly before paying',
            'Never send money in advance',
            'Use in-app messaging for all communication',
          ].map((tip, i) => (
            <View key={i} style={styles.safetyTipRow}>
              <Text style={styles.safetyBullet}>•</Text>
              <Text style={styles.safetyTip}>{tip}</Text>
            </View>
          ))}
        </View>

        {/* ─── Similar listings ─── */}
        {related.length > 0 && (
          <View style={{ marginTop: spacing.lg }}>
            <Text style={[styles.sectionTitle, { marginBottom: spacing.md }]}>
              Similar Listings
            </Text>
            <FlatList
              data={related}
              horizontal
              showsHorizontalScrollIndicator={false}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ gap: spacing.md }}
              renderItem={({ item }) => (
                <View style={{ width: 170 }}>
                  <ListingCard listing={item} />
                </View>
              )}
            />
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.background },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    padding: spacing.xxxl,
  },
  notFoundTitle: { fontSize: typography.xl, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  notFoundSub: { fontSize: typography.base, color: colors.textSecondary, marginBottom: spacing.xl },
  browseBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
  },
  browseBtnText: { color: '#fff', fontWeight: '700', fontSize: typography.base },
  body: { padding: spacing.lg, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
    ...shadow.sm,
  },
  safetyCard: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  badgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  title: {
    fontSize: typography.xxl,
    fontWeight: '800',
    color: colors.text,
    lineHeight: 30,
    letterSpacing: -0.5,
  },
  price: {
    fontSize: typography.xxxl,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: -1,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderMid,
  },
  actionBtnActive: {
    backgroundColor: colors.redLight,
    borderColor: '#fca5a5',
  },
  actionBtnSold: {
    backgroundColor: colors.greenLight,
    borderColor: '#6ee7b7',
  },
  actionBtnDanger: {
    backgroundColor: colors.redLight,
    borderColor: '#fca5a5',
  },
  actionBtnText: {
    fontSize: typography.sm,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  actionBtnTextActive: {
    color: colors.red,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: typography.sm,
    color: colors.textSecondary,
  },
  sectionTitle: {
    fontSize: typography.lg,
    fontWeight: '700',
    color: colors.text,
  },
  detailGrid: { gap: spacing.sm },
  detailRow: { flexDirection: 'row', gap: spacing.sm },
  description: {
    fontSize: typography.base,
    color: colors.textSecondary,
    lineHeight: 23,
  },
  sellerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primaryMid,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarInitial: {
    fontSize: typography.xl,
    fontWeight: '700',
    color: colors.primary,
  },
  sellerName: {
    fontSize: typography.base,
    fontWeight: '700',
    color: colors.text,
    flex: 1,
  },
  proBadge: {
    backgroundColor: colors.purpleLight,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  proText: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.purple,
  },
  ratingText: {
    fontSize: typography.xs,
    color: colors.textSecondary,
  },
  memberSince: {
    fontSize: typography.xs,
    color: colors.textMuted,
    marginTop: 2,
  },
  contactButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  msgBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.primaryLight,
    borderWidth: 1.5,
    borderColor: colors.primaryMid,
  },
  msgBtnText: {
    color: colors.primary,
    fontWeight: '700',
    fontSize: typography.sm,
  },
  whatsappBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: '#f0fdf4',
    borderWidth: 1.5,
    borderColor: '#bbf7d0',
  },
  whatsappBtnText: {
    color: '#15803d',
    fontWeight: '700',
    fontSize: typography.sm,
  },
  telegramBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: '#e8f7fe',
    borderWidth: 1.5,
    borderColor: '#bae8fb',
  },
  telegramBtnText: {
    color: '#1a7fa8',
    fontWeight: '700',
    fontSize: typography.sm,
  },
  phoneBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.greenLight,
    borderWidth: 1.5,
    borderColor: '#6ee7b7',
  },
  phoneBtnText: {
    color: '#065f46',
    fontWeight: '700',
    fontSize: typography.sm,
  },
  profileLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  profileLinkText: {
    fontSize: typography.sm,
    color: colors.primary,
    fontWeight: '600',
  },
  safetyTitle: {
    fontSize: typography.base,
    fontWeight: '700',
    color: '#92400e',
  },
  safetyTipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  safetyBullet: {
    color: '#b45309',
    fontSize: typography.sm,
    lineHeight: 20,
  },
  safetyTip: {
    flex: 1,
    fontSize: typography.sm,
    color: '#b45309',
    lineHeight: 20,
  },
});
