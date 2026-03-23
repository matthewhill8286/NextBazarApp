import React from 'react';
import { View, Text, StyleSheet, Pressable, TouchableOpacity } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, radius, typography, shadow } from '@/constants/theme';
import { formatPrice, timeAgo, conditionLabel } from '@/lib/format';
import { useFavorites } from '@/lib/favorites-context';
import { useAuth } from '@/lib/auth-context';
import type { Listing } from '@/lib/types';

interface Props {
  listing: Listing;
}

export default function ListingCard({ listing }: Props) {
  const { isSaved, toggle } = useFavorites();
  const { user } = useAuth();
  const saved = isSaved(listing.id);
  const isOwner = !!user && user.id === listing.user_id;

  const images = listing.listing_images
    ? [...listing.listing_images].sort((a, b) => a.sort_order - b.sort_order)
    : [];
  const imageUri = images[0]?.url ?? listing.primary_image_url ?? null;

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={() => router.push(`/listing/${listing.slug}`)}
    >
      {/* Image */}
      <View style={styles.imageWrap}>
        {imageUri ? (
          <Image
            source={{ uri: imageUri }}
            style={styles.image}
            contentFit="cover"
            transition={150}
          />
        ) : (
          <View style={[styles.image, styles.imagePlaceholder]}>
            <Text style={styles.placeholderIcon}>🖼️</Text>
          </View>
        )}

        {/* Status / promo badges */}
        <View style={styles.badges}>
          {listing.status === 'sold' && (
            <View style={[styles.badge, { backgroundColor: '#111827' }]}>
              <Text style={styles.badgeText}>SOLD</Text>
            </View>
          )}
          {listing.is_promoted && listing.status !== 'sold' && (
            <View style={[styles.badge, { backgroundColor: colors.amber }]}>
              <Text style={styles.badgeText}>Featured</Text>
            </View>
          )}
          {listing.is_urgent && listing.status !== 'sold' && (
            <View style={[styles.badge, { backgroundColor: colors.red }]}>
              <Text style={styles.badgeText}>Urgent</Text>
            </View>
          )}
        </View>

        {/* Heart / save button — hidden for listing owner */}
        {!isOwner && (
          <TouchableOpacity
            style={styles.heartBtn}
            onPress={(e) => { e.stopPropagation(); toggle(listing.id); }}
            hitSlop={8}
            activeOpacity={0.7}
          >
            <Ionicons
              name={saved ? 'heart' : 'heart-outline'}
              size={18}
              color={saved ? colors.red : '#fff'}
            />
          </TouchableOpacity>
        )}
      </View>

      {/* Content */}
      <View style={styles.content}>
        <Text style={styles.price}>{formatPrice(listing.price, listing.currency)}</Text>
        <Text style={styles.title} numberOfLines={2}>
          {listing.title}
        </Text>

        <View style={styles.meta}>
          {listing.locations?.name && (
            <Text style={styles.metaText} numberOfLines={1}>
              📍 {listing.locations.name}
            </Text>
          )}
          <Text style={styles.metaText}>{timeAgo(listing.created_at)}</Text>
        </View>

        {listing.condition && (
          <View style={styles.conditionBadge}>
            <Text style={styles.conditionText}>{conditionLabel(listing.condition)}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadow.sm,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  imageWrap: {
    width: '100%',
    aspectRatio: 4 / 3,
    position: 'relative',
  },
  image: {
    width: '100%',
    aspectRatio: 4 / 3,
  },
  imagePlaceholder: {
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderIcon: {
    fontSize: 28,
  },
  badges: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  heartBtn: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  badgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  content: {
    padding: spacing.md,
    gap: 3,
  },
  price: {
    fontSize: typography.lg,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: -0.3,
  },
  title: {
    fontSize: typography.sm,
    fontWeight: '600',
    color: colors.text,
    lineHeight: 18,
  },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  metaText: {
    fontSize: typography.xs,
    color: colors.textMuted,
  },
  conditionBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
    marginTop: 3,
  },
  conditionText: {
    fontSize: 10,
    color: colors.primary,
    fontWeight: '600',
  },
});
