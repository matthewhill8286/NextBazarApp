import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';
import { colors, spacing, radius, typography, shadow } from '@/constants/theme';
import { timeAgo } from '@/lib/format';
import type { Conversation } from '@/lib/types';

export default function MessagesScreen() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  async function fetchConversations() {
    if (!user) return;
    const { data } = await supabase
      .from('conversations')
      .select(`
        *,
        listings:listing_id ( id, title, slug, primary_image_url ),
        buyer:buyer_id ( id, display_name, avatar_url ),
        seller:seller_id ( id, display_name, avatar_url )
      `)
      .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`)
      .order('last_message_at', { ascending: false, nullsFirst: false });
    if (data) setConversations(data as Conversation[]);
  }

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      fetchConversations().finally(() => setLoading(false));

      // Real-time: refresh when a new message arrives in any of my conversations
      const channel = supabase
        .channel('inbox-realtime')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'conversations' },
          () => { fetchConversations(); }
        )
        .subscribe();

      return () => { supabase.removeChannel(channel); };
    }, [user])
  );

  async function onRefresh() {
    setRefreshing(true);
    await fetchConversations();
    setRefreshing(false);
  }

  // Not signed in
  if (!user) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Messages</Text>
        </View>
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>💬</Text>
          <Text style={styles.emptyTitle}>Sign in to see messages</Text>
          <Text style={styles.emptySub}>Chat directly with buyers and sellers.</Text>
          <TouchableOpacity
            style={styles.signInBtn}
            onPress={() => router.push('/auth/login')}
            activeOpacity={0.85}
          >
            <Text style={styles.signInBtnText}>Sign in</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Messages</Text>
        </View>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  function renderItem({ item }: { item: Conversation }) {
    const isBuyer = item.buyer_id === user!.id;
    const other = isBuyer ? item.seller : item.buyer;
    const unread = isBuyer ? item.buyer_unread : item.seller_unread;

    const initials = other?.display_name
      ?.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2) ?? '?';

    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() => router.push(`/messages/${item.id}` as any)}
        activeOpacity={0.75}
      >
        {/* Avatar */}
        <View style={styles.avatar}>
          {other?.avatar_url ? (
            <Image source={{ uri: other.avatar_url }} style={styles.avatarImg} contentFit="cover" />
          ) : (
            <Text style={styles.avatarInitial}>{initials}</Text>
          )}
          {unread > 0 && <View style={styles.unreadDot} />}
        </View>

        {/* Content */}
        <View style={styles.rowContent}>
          <View style={styles.rowTop}>
            <Text style={[styles.rowName, unread > 0 && styles.rowNameBold]} numberOfLines={1}>
              {other?.display_name ?? 'User'}
            </Text>
            {item.last_message_at && (
              <Text style={styles.rowTime}>{timeAgo(item.last_message_at)}</Text>
            )}
          </View>
          <Text style={styles.rowListing} numberOfLines={1}>
            Re: {item.listings?.title ?? 'Listing'}
          </Text>
          <Text
            style={[styles.rowLastMsg, unread > 0 && styles.rowLastMsgBold]}
            numberOfLines={1}
          >
            {item.last_message ?? 'No messages yet'}
          </Text>
        </View>

        {/* Unread badge */}
        {unread > 0 && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadBadgeText}>{unread > 99 ? '99+' : unread}</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Messages</Text>
      </View>
      <FlatList
        data={conversations}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={conversations.length === 0 ? styles.emptyFlex : undefined}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>💬</Text>
            <Text style={styles.emptyTitle}>No messages yet</Text>
            <Text style={styles.emptySub}>
              When you contact a seller or receive an enquiry, it'll appear here.
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  headerTitle: {
    fontSize: typography.xxl,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.5,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyFlex: { flex: 1 },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxxl,
    gap: spacing.md,
  },
  emptyIcon: { fontSize: 52 },
  emptyTitle: {
    fontSize: typography.lg,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  emptySub: {
    fontSize: typography.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  signInBtn: {
    marginTop: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.xxxl,
    paddingVertical: 14,
    ...shadow.sm,
  },
  signInBtnText: { color: '#fff', fontWeight: '700', fontSize: typography.base },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
  },
  separator: { height: 1, backgroundColor: colors.border, marginLeft: 80 },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.primaryMid,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
    position: 'relative',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarInitial: { fontSize: 18, fontWeight: '700', color: colors.primary },
  unreadDot: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  rowContent: { flex: 1, gap: 2 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowName: { fontSize: typography.base, fontWeight: '500', color: colors.text, flex: 1 },
  rowNameBold: { fontWeight: '700' },
  rowTime: { fontSize: typography.xs, color: colors.textMuted, marginLeft: spacing.sm },
  rowListing: { fontSize: typography.xs, color: colors.primary, fontWeight: '600' },
  rowLastMsg: { fontSize: typography.sm, color: colors.textSecondary },
  rowLastMsgBold: { color: colors.text, fontWeight: '600' },
  unreadBadge: {
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  unreadBadgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
});
