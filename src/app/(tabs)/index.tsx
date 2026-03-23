import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { supabase, LISTING_SELECT } from "@/lib/supabase";
import { useTheme } from "@/hooks/use-theme";
import ListingCard from "@/components/ListingCard";
import { useAuth } from "@/lib/auth-context";
import type { Category, Listing } from "@/lib/types";

function ListingGrid({ listings }: { listings: Listing[] }) {
  const theme = useTheme();
  const pairs: (Listing | null)[][] = [];
  for (let i = 0; i < listings.length; i += 2) {
    pairs.push([listings[i], listings[i + 1] ?? null]);
  }
  return (
    <View style={[gridStyles.container, { gap: theme.spacing.md }]}>
      {pairs.map((pair, i) => (
        <View key={i} style={[gridStyles.row, { gap: theme.spacing.md }]}>
          <View style={gridStyles.cell}>
            <ListingCard listing={pair[0]!} />
          </View>
          {pair[1] ? (
            <View style={gridStyles.cell}>
              <ListingCard listing={pair[1]} />
            </View>
          ) : (
            <View style={gridStyles.cell} />
          )}
        </View>
      ))}
    </View>
  );
}

const gridStyles = StyleSheet.create({
  container: {},
  row: { flexDirection: "row" },
  cell: { flex: 1 },
});

export default function HomeScreen() {
  const theme = useTheme();
  const colors = theme;
  const { user } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [featured, setFeatured] = useState<Listing[]>([]);
  const [recent, setRecent] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  async function loadData() {
    const [catRes, featRes, recentRes] = await Promise.all([
      supabase.from("categories").select("id, name, slug, icon").order("name"),
      supabase
        .from("listings")
        .select(LISTING_SELECT)
        .eq("status", "active")
        .eq("is_promoted", true)
        .order("created_at", { ascending: false })
        .limit(12),
      supabase
        .from("listings")
        .select(LISTING_SELECT)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    if (catRes.data) setCategories(catRes.data);
    if (featRes.data) setFeatured(featRes.data);
    if (recentRes.data) setRecent(recentRes.data);
    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, []);

  if (loading) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: colors.background },
        ]}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={["top"]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }
      >
        {/* ─── Header ─── */}
        <View
          style={[
            styles.header,
            {
              paddingHorizontal: colors.spacing.lg,
              paddingTop: colors.spacing.md,
              paddingBottom: colors.spacing.lg,
            },
          ]}
        >
          <View>
            <Text
              style={[
                styles.logo,
                { fontSize: colors.typography.xxl, color: colors.primary },
              ]}
            >
              bazaar
            </Text>
            <Text
              style={[
                styles.logoSub,
                { fontSize: colors.typography.xs, color: colors.textMuted },
              ]}
            >
              Cyprus Marketplace
            </Text>
          </View>
          <TouchableOpacity
            style={[
              styles.postAdBtn,
              {
                backgroundColor: colors.primary,
                paddingHorizontal: colors.spacing.md,
                paddingVertical: colors.spacing.sm + 1,
                borderRadius: colors.radius.md,
                ...colors.shadow.sm,
              },
            ]}
            activeOpacity={0.85}
            onPress={() => router.push(user ? "/post" : ("/auth/login" as any))}
          >
            <Ionicons name="add" size={15} color="#fff" />
            <Text
              style={[styles.postAdText, { fontSize: colors.typography.sm }]}
            >
              Post Ad
            </Text>
          </TouchableOpacity>
        </View>

        {/* ─── Search bar (tappable shortcut to Search tab) ─── */}
        <Pressable
          style={[
            styles.searchBar,
            {
              gap: colors.spacing.sm,
              backgroundColor: colors.surface,
              borderRadius: colors.radius.lg,
              borderColor: colors.borderMid,
              paddingHorizontal: colors.spacing.md,
              paddingVertical: 13,
              marginHorizontal: colors.spacing.lg,
              marginBottom: colors.spacing.md,
              ...colors.shadow.sm,
            },
          ]}
          onPress={() => router.push("/(tabs)/search")}
        >
          <Ionicons name="search-outline" size={17} color={colors.textMuted} />
          <Text
            style={[
              styles.searchPlaceholder,
              { color: colors.textMuted, fontSize: colors.typography.base },
            ]}
          >
            Search listings in Cyprus…
          </Text>
        </Pressable>

        {/* ─── Categories ─── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.catScroll,
            {
              paddingHorizontal: colors.spacing.lg,
              paddingBottom: colors.spacing.lg,
            },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.catChip,
              {
                backgroundColor: colors.surface,
                paddingHorizontal: colors.spacing.md,
                borderColor: colors.border,
              },
            ]}
            onPress={() => router.push("/(tabs)/search")}
          >
            <Text
              style={[
                styles.catChipText,
                { fontSize: colors.typography.sm, color: colors.text },
              ]}
            >
              🔍 All
            </Text>
          </TouchableOpacity>
          {categories.map((cat) => (
            <TouchableOpacity
              key={cat.id}
              style={[
                styles.catChip,
                {
                  backgroundColor: colors.surface,
                  paddingHorizontal: colors.spacing.md,
                  borderColor: colors.border,
                },
              ]}
              onPress={() =>
                router.push({
                  pathname: "/(tabs)/search",
                  params: { category: cat.slug },
                })
              }
            >
              <Text
                style={[
                  styles.catChipText,
                  { fontSize: colors.typography.sm, color: colors.text },
                ]}
              >
                {cat.icon} {cat.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* ─── Featured ─── */}
        {featured.length > 0 && (
          <View style={[styles.section, { marginBottom: colors.spacing.xl }]}>
            <View
              style={[
                styles.sectionHead,
                {
                  paddingHorizontal: colors.spacing.lg,
                  marginBottom: colors.spacing.md,
                },
              ]}
            >
              <Text
                style={[
                  styles.sectionTitle,
                  { fontSize: colors.typography.lg, color: colors.text },
                ]}
              >
                ⭐ Featured
              </Text>
              <TouchableOpacity onPress={() => router.push("/(tabs)/search")}>
                <Text
                  style={[
                    styles.sectionLink,
                    { fontSize: colors.typography.sm, color: colors.primary },
                  ]}
                >
                  See all
                </Text>
              </TouchableOpacity>
            </View>
            <FlatList
              data={featured}
              horizontal
              showsHorizontalScrollIndicator={false}
              keyExtractor={(item) => item.id}
              contentContainerStyle={[
                styles.featuredScroll,
                {
                  paddingHorizontal: colors.spacing.lg,
                  gap: colors.spacing.md,
                },
              ]}
              renderItem={({ item }) => (
                <View style={styles.featuredCard}>
                  <ListingCard listing={item} />
                </View>
              )}
            />
          </View>
        )}

        {/* ─── Recent listings ─── */}
        {recent.length > 0 && (
          <View style={styles.section}>
            <View
              style={[
                styles.sectionHead,
                {
                  paddingHorizontal: colors.spacing.lg,
                  marginBottom: colors.spacing.md,
                },
              ]}
            >
              <Text
                style={[
                  styles.sectionTitle,
                  { fontSize: colors.typography.lg, color: colors.text },
                ]}
              >
                Recent Listings
              </Text>
            </View>
            <View
              style={[styles.grid, { paddingHorizontal: colors.spacing.lg }]}
            >
              <ListingGrid listings={recent} />
            </View>
          </View>
        )}

        <View style={{ height: colors.spacing.xxxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  logo: {
    fontWeight: "800",
    letterSpacing: -1,
  },
  logoSub: {
    marginTop: 1,
  },
  postAdBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  postAdText: {
    color: "#fff",
    fontWeight: "700",
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
  },
  searchPlaceholder: {},
  catScroll: {
    gap: 8, // spacing.sm
  },
  catChip: {
    borderRadius: 999, // radius.full
    paddingVertical: 7,
    borderWidth: 1,
  },
  catChipText: {
    fontWeight: "500",
  },
  section: {},
  sectionHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: {
    fontWeight: "700",
  },
  sectionLink: {
    fontWeight: "600",
  },
  featuredScroll: {},
  featuredCard: {
    width: 185,
  },
  grid: {},
});
