import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { supabase, LISTING_SELECT } from '@/lib/supabase';
import { useAuth } from '@/lib/auth-context';
import { useFavorites } from '@/lib/favorites-context';
import { colors, spacing, radius, typography, shadow } from '@/constants/theme';
import ListingCard from '@/components/ListingCard';
import EmptyState from '@/components/EmptyState';
import type { Listing } from '@/lib/types';

export default function SavedScreen() {
  const { user } = useAuth();
  const { savedIds } = useFavorites();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  async function loadSaved() {
    if (!user) return;
    setLoading(true);

    const { data } = await supabase
      .from('listing_favorites')
      .select(`listing:listing_id(${LISTING_SELECT})`)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (data) {
      const listings = data
        .map((row: any) => row.listing)
        .filter(Boolean) as Listing[];
      setListings(listings);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadSaved();
  }, [user]);

  // When a new listing is saved (savedIds grows beyond what we have loaded),
  // re-fetch after a short delay to let the DB write complete
  useEffect(() => {
    const loadedIds = new Set(listings.map((l) => l.id));
    const hasNewSave = [...savedIds].some((id) => !loadedIds.has(id));
    if (!hasNewSave || !user) return;
    const timer = setTimeout(() => loadSaved(), 600);
    return () => clearTimeout(timer);
  }, [savedIds.size]);

  // Re-filter in real-time as user unsaves items (no re-fetch needed for removals)
  const visibleListings = listings.filter((l) => savedIds.has(l.id));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadSaved();
    setRefreshing(false);
  }, [user]);

  const renderItem = ({ item, index }: { item: Listing; index: number }) => {
    const isLeft = index % 2 === 0;
    return (
      <View
        style={[
          styles.gridItem,
          isLeft ? { paddingRight: spacing.sm / 2 } : { paddingLeft: spacing.sm / 2 },
        ]}
      >
        <ListingCard listing={item} />
      </View>
    );
  };

  // Not signed in
  if (!user) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Saved</Text>
        </View>
        <View style={styles.authPrompt}>
          <Text style={styles.authIcon}>❤️</Text>
          <Text style={styles.authTitle}>Save your favourites</Text>
          <Text style={styles.authSub}>
            Sign in to save listings and access them from any device.
          </Text>
          <TouchableOpacity
            style={styles.signInBtn}
            onPress={() => router.push('/auth/login')}
            activeOpacity={0.85}
          >
            <Text style={styles.signInBtnText}>Sign in</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/auth/register')}>
            <Text style={styles.registerLink}>Create an account</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Signed in — loading
  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Saved</Text>
        </View>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  // Signed in — empty
  if (visibleListings.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Saved</Text>
        </View>
        <EmptyState
          icon="🔖"
          title="No saved listings yet"
          description="Tap the heart on any listing to save it here."
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <FlatList
        data={visibleListings}
        numColumns={2}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Saved</Text>
            <Text style={styles.headerCount}>{visibleListings.length} listing{visibleListings.length !== 1 ? 's' : ''}</Text>
          </View>
        }
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  headerTitle: {
    fontSize: typography.xxl,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.5,
  },
  headerCount: {
    fontSize: typography.sm,
    color: colors.textMuted,
    fontWeight: '500',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authPrompt: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxxl,
    gap: spacing.lg,
  },
  authIcon: { fontSize: 52 },
  authTitle: {
    fontSize: typography.xl,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
  },
  authSub: {
    fontSize: typography.base,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  signInBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.xxxl,
    paddingVertical: 14,
    ...shadow.sm,
  },
  signInBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: typography.base,
  },
  registerLink: {
    fontSize: typography.sm,
    color: colors.primary,
    fontWeight: '600',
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
