import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { supabase, LISTING_SELECT } from '@/lib/supabase';
import { colors, spacing, radius, typography, shadow } from '@/constants/theme';
import ListingCard from '@/components/ListingCard';
import EmptyState from '@/components/EmptyState';
import type { Listing, Profile } from '@/lib/types';

function Stars({ rating }: { rating: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons
          key={i}
          name={i <= Math.round(rating) ? 'star' : 'star-outline'}
          size={14}
          color="#f59e0b"
        />
      ))}
    </View>
  );
}

export default function SellerProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const [profileRes, listingsRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, display_name, avatar_url, verified, rating, total_reviews, is_dealer, created_at, whatsapp_number, telegram_username')
          .eq('id', id)
          .single(),
        supabase
          .from('listings')
          .select(LISTING_SELECT)
          .eq('user_id', id)
          .eq('status', 'active')
          .order('created_at', { ascending: false })
          .limit(40),
      ]);

      if (profileRes.data) setProfile(profileRes.data);
      if (listingsRes.data) setListings(listingsRes.data);
      setLoading(false);
    }
    load();
  }, [id]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const sellerYear = profile?.created_at ? new Date(profile.created_at).getFullYear() : null;

  const renderItem = ({ item, index }: { item: Listing; index: number }) => {
    const isLeft = index % 2 === 0;
    return (
      <View style={[styles.gridItem, isLeft ? { paddingRight: spacing.sm / 2 } : { paddingLeft: spacing.sm / 2 }]}>
        <ListingCard listing={item} />
      </View>
    );
  };

  const ListHeader = (
    <View style={styles.header}>
      {/* Avatar */}
      <View style={styles.avatarWrap}>
        {profile?.avatar_url ? (
          <Image source={{ uri: profile.avatar_url }} style={styles.avatar} contentFit="cover" />
        ) : (
          <Text style={styles.avatarInitial}>
            {(profile?.display_name ?? 'U')[0].toUpperCase()}
          </Text>
        )}
      </View>

      {/* Name + badges */}
      <View style={styles.nameRow}>
        <Text style={styles.name}>{profile?.display_name ?? 'Seller'}</Text>
        {profile?.verified && (
          <Ionicons name="shield-checkmark" size={18} color={colors.primary} />
        )}
        {profile?.is_dealer && (
          <View style={styles.proBadge}>
            <Text style={styles.proText}>PRO</Text>
          </View>
        )}
      </View>

      {/* Rating */}
      {!!profile?.rating && (
        <View style={styles.ratingRow}>
          <Stars rating={profile.rating} />
          <Text style={styles.ratingText}>
            {profile.rating.toFixed(1)} · {profile.total_reviews} review{profile.total_reviews !== 1 ? 's' : ''}
          </Text>
        </View>
      )}

      {sellerYear && (
        <Text style={styles.memberSince}>Member since {sellerYear}</Text>
      )}

      <View style={styles.divider} />

      <Text style={styles.listingsTitle}>
        Active Listings ({listings.length})
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      {listings.length === 0 ? (
        <>
          {ListHeader}
          <EmptyState icon="📭" title="No listings yet" description="This seller has no active listings." />
        </>
      ) : (
        <FlatList
          data={listings}
          numColumns={2}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          ListHeaderComponent={ListHeader}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  header: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: spacing.lg,
  },
  avatarWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primaryMid,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: spacing.md,
    ...shadow.md,
  },
  avatar: { width: '100%', height: '100%' },
  avatarInitial: {
    fontSize: 32,
    fontWeight: '700',
    color: colors.primary,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing.sm,
  },
  name: {
    fontSize: typography.xl,
    fontWeight: '800',
    color: colors.text,
  },
  proBadge: {
    backgroundColor: colors.purpleLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  proText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.purple,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  ratingText: {
    fontSize: typography.sm,
    color: colors.textSecondary,
  },
  memberSince: {
    fontSize: typography.sm,
    color: colors.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    alignSelf: 'stretch',
    marginVertical: spacing.lg,
  },
  listingsTitle: {
    fontSize: typography.lg,
    fontWeight: '700',
    color: colors.text,
    alignSelf: 'flex-start',
  },
  gridItem: {
    flex: 1,
    paddingBottom: spacing.md,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
});
