import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { formatPrice, timeAgo } from "@/lib/format";
import { colors, spacing, radius, typography, shadow } from "@/constants/theme";
import type { Listing } from "@/lib/types";

type StatusFilter = "all" | "active" | "sold" | "draft";

const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "sold", label: "Sold" },
  { value: "draft", label: "Draft" },
];

const STATUS_COLORS: Record<
  string,
  { bg: string; text: string; label: string }
> = {
  active: { bg: colors.greenLight, text: "#065f46", label: "Active" },
  sold: { bg: "#f3f4f6", text: colors.textSecondary, label: "Sold" },
  draft: { bg: colors.amberLight, text: colors.amberDark, label: "Draft" },
  expired: { bg: colors.redLight, text: colors.redDark, label: "Expired" },
};

const MY_LISTING_SELECT = `
  id, slug, title, price, currency, price_type, status,
  primary_image_url, created_at, view_count, favorite_count,
  listing_images(url, sort_order)
`;

export default function MyListingsScreen() {
  const { user } = useAuth();
  const [listings, setListings] = useState<Listing[]>([]);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!user) {
      router.replace("/auth/login" as any);
      return;
    }
    loadListings();
  }, [user, filter]);

  async function loadListings() {
    if (!user) return;
    let query = supabase
      .from("listings")
      .select(MY_LISTING_SELECT)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (filter !== "all") {
      query = query.eq("status", filter);
    }

    const { data } = await query;
    setListings((data as Listing[]) ?? []);
    setLoading(false);
    setRefreshing(false);
  }

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadListings();
  }, [filter, user]);

  async function handleMarkSold(listing: Listing) {
    if (listing.status === "sold") {
      // Re-activate
      Alert.alert("Re-activate listing", "Mark this listing as active again?", [
        { text: "Cancel", style: "cancel" },
        {
          text: "Re-activate",
          onPress: async () => {
            await supabase
              .from("listings")
              .update({ status: "active" })
              .eq("id", listing.id);
            loadListings();
          },
        },
      ]);
      return;
    }

    Alert.alert("Mark as sold", `Mark "${listing.title}" as sold?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Mark sold",
        onPress: async () => {
          await supabase
            .from("listings")
            .update({ status: "sold" })
            .eq("id", listing.id);
          loadListings();
        },
      },
    ]);
  }

  async function handleDelete(listing: Listing) {
    Alert.alert(
      "Delete listing",
      `Are you sure you want to delete "${listing.title}"? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await supabase.from("listings").delete().eq("id", listing.id);
            setListings((prev) => prev.filter((l) => l.id !== listing.id));
          },
        },
      ],
    );
  }

  const statusConfig = (status: string) =>
    STATUS_COLORS[status] ?? {
      bg: colors.border,
      text: colors.textMuted,
      label: status,
    };

  function renderItem({ item }: { item: Listing }) {
    const images = item.listing_images
      ? [...item.listing_images].sort((a, b) => a.sort_order - b.sort_order)
      : [];
    const imageUri = images[0]?.url ?? item.primary_image_url ?? null;
    const status = statusConfig(item.status);
    const isSold = item.status === "sold";

    return (
      <TouchableOpacity
        style={[styles.card, isSold && styles.cardSold]}
        onPress={() => router.push(`/listing/${item.slug}` as any)}
        activeOpacity={0.85}
      >
        {/* Thumbnail */}
        <View style={styles.thumb}>
          {imageUri ? (
            <Image
              source={{ uri: imageUri }}
              style={styles.thumbImg}
              contentFit="cover"
              transition={150}
            />
          ) : (
            <View style={[styles.thumbImg, styles.thumbPlaceholder]}>
              <Text style={{ fontSize: 22 }}>🖼️</Text>
            </View>
          )}
          {isSold && (
            <View style={styles.soldOverlay}>
              <Text style={styles.soldOverlayText}>SOLD</Text>
            </View>
          )}
        </View>

        {/* Info */}
        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={styles.price}>
            {formatPrice(item.price, item.currency)}
          </Text>

          <View style={styles.metaRow}>
            <View style={[styles.statusBadge, { backgroundColor: status.bg }]}>
              <Text style={[styles.statusText, { color: status.text }]}>
                {status.label}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Ionicons name="eye-outline" size={11} color={colors.textMuted} />
              <Text style={styles.meta}>{item.view_count ?? 0}</Text>
            </View>
            <View style={styles.metaItem}>
              <Ionicons
                name="heart-outline"
                size={11}
                color={colors.textMuted}
              />
              <Text style={styles.meta}>{item.favorite_count ?? 0}</Text>
            </View>
            <Text style={styles.meta}>{timeAgo(item.created_at)}</Text>
          </View>
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => handleMarkSold(item)}
            hitSlop={6}
          >
            <Ionicons
              name={isSold ? "refresh-outline" : "checkmark-circle-outline"}
              size={20}
              color={isSold ? colors.primary : colors.green}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => handleDelete(item)}
            hitSlop={6}
          >
            <Ionicons name="trash-outline" size={20} color={colors.red} />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  }

  const filtered = listings; // already filtered by query

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Listings</Text>
        <TouchableOpacity
          style={styles.postBtn}
          onPress={() => router.push("/post" as any)}
          hitSlop={8}
        >
          <Ionicons name="add" size={18} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Filter tabs */}
      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f.value}
            style={[
              styles.filterChip,
              filter === f.value && styles.filterChipActive,
            ]}
            onPress={() => {
              setLoading(true);
              setFilter(f.value);
            }}
          >
            <Text
              style={[
                styles.filterText,
                filter === f.value && styles.filterTextActive,
              ]}
            >
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.center}>
          <Text style={{ fontSize: 44, marginBottom: spacing.lg }}>📭</Text>
          <Text style={styles.emptyTitle}>
            {filter === "all" ? "No listings yet" : `No ${filter} listings`}
          </Text>
          <Text style={styles.emptySub}>
            {filter === "all"
              ? "Tap the + button to post your first listing."
              : "Switch filters to see other listings."}
          </Text>
          {filter === "all" && (
            <TouchableOpacity
              style={styles.postAdBtn}
              onPress={() => router.push("/post" as any)}
              activeOpacity={0.85}
            >
              <Ionicons name="add-circle-outline" size={18} color="#fff" />
              <Text style={styles.postAdText}>Post a Listing</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
            />
          }
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    fontSize: typography.lg,
    fontWeight: "700",
    color: colors.text,
  },
  postBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  filters: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderMid,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: {
    fontSize: typography.sm,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  filterTextActive: {
    color: "#fff",
  },
  list: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  card: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    ...shadow.sm,
  },
  cardSold: {
    opacity: 0.75,
  },
  thumb: {
    width: 90,
    height: 90,
    position: "relative",
  },
  thumbImg: {
    width: "100%",
    height: "100%",
  },
  thumbPlaceholder: {
    backgroundColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  soldOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  soldOverlayText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
  },
  info: {
    flex: 1,
    padding: spacing.md,
    gap: 4,
    justifyContent: "center",
  },
  title: {
    fontSize: typography.sm,
    fontWeight: "600",
    color: colors.text,
    lineHeight: 17,
  },
  price: {
    fontSize: typography.base,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: -0.3,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  statusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  statusText: {
    fontSize: 10,
    fontWeight: "700",
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  meta: {
    fontSize: typography.xs,
    color: colors.textMuted,
  },
  actions: {
    paddingHorizontal: spacing.sm,
    justifyContent: "center",
    gap: spacing.sm,
  },
  actionBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xxxl,
    gap: spacing.md,
  },
  emptyTitle: {
    fontSize: typography.xl,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },
  emptySub: {
    fontSize: typography.base,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 22,
  },
  postAdBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: 13,
    borderRadius: radius.lg,
    marginTop: spacing.sm,
    ...shadow.sm,
  },
  postAdText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: typography.base,
  },
});
