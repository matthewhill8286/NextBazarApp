import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Modal,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { supabase, LISTING_SELECT } from "@/lib/supabase";
import { colors, spacing, radius, typography, shadow } from "@/constants/theme";
import SearchBar from "@/components/SearchBar";
import ListingCard from "@/components/ListingCard";
import EmptyState from "@/components/EmptyState";
import type { Category, Listing, Location } from "@/lib/types";

type SearchParams = { query?: string; category?: string };

type SortValue = "newest" | "oldest" | "price_asc" | "price_desc" | "popular";

const SORT_OPTIONS: { value: SortValue; label: string; icon: string }[] = [
  { value: "newest", label: "Newest first", icon: "time-outline" },
  { value: "price_asc", label: "Price: Low → High", icon: "arrow-up-outline" },
  { value: "price_desc", label: "Price: High → Low", icon: "arrow-down-outline" },
  { value: "popular", label: "Most viewed", icon: "eye-outline" },
];

const CONDITIONS = [
  { value: "new", label: "New" },
  { value: "like_new", label: "Like New" },
  { value: "good", label: "Good" },
  { value: "fair", label: "Fair" },
  { value: "poor", label: "Poor" },
];

type Filters = {
  sort: SortValue;
  locationId: string;
  condition: string;
  minPrice: string;
  maxPrice: string;
};

const DEFAULT_FILTERS: Filters = {
  sort: "newest",
  locationId: "",
  condition: "",
  minPrice: "",
  maxPrice: "",
};

export default function SearchScreen() {
  const params = useLocalSearchParams<SearchParams>();

  const [query, setQuery] = useState(params.query ?? "");
  const [selectedCatSlug, setSelectedCatSlug] = useState(params.category ?? "");
  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [resultCount, setResultCount] = useState(0);

  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [draftFilters, setDraftFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [showFilters, setShowFilters] = useState(false);

  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeFilterCount = [
    filters.sort !== "newest",
    !!filters.locationId,
    !!filters.condition,
    !!filters.minPrice || !!filters.maxPrice,
  ].filter(Boolean).length;

  useEffect(() => {
    Promise.all([
      supabase.from("categories").select("id, name, slug, icon").order("name"),
      supabase.from("locations").select("id, name, slug").order("name"),
    ]).then(([{ data: cats }, { data: locs }]) => {
      if (cats) setCategories(cats);
      if (locs) setLocations(locs);
    });
  }, []);

  useEffect(() => {
    if (params.category && params.category !== selectedCatSlug) {
      setSelectedCatSlug(params.category);
    }
  }, [params.category]);

  useEffect(() => {
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => {
      doSearch(query, selectedCatSlug, filters);
    }, 350);
    return () => { if (searchTimeout.current) clearTimeout(searchTimeout.current); };
  }, [query, selectedCatSlug, filters]);

  async function doSearch(q: string, catSlug: string, f: Filters) {
    setLoading(true);
    setHasSearched(true);

    const hasActiveFilter = q.trim() || catSlug || f.locationId || f.condition || f.minPrice || f.maxPrice;

    let qb = supabase
      .from("listings")
      .select(LISTING_SELECT)
      .eq("status", "active");

    if (!hasActiveFilter) {
      qb = qb.eq("is_promoted", true);
    }

    if (q.trim()) qb = qb.ilike("title", `%${q.trim()}%`);

    if (catSlug) {
      const { data: cat } = await supabase
        .from("categories").select("id").eq("slug", catSlug).single();
      if (cat) qb = qb.eq("category_id", cat.id);
    }

    if (f.locationId) qb = qb.eq("location_id", f.locationId);
    if (f.condition) qb = qb.eq("condition", f.condition);
    if (f.minPrice) qb = qb.gte("price", parseFloat(f.minPrice));
    if (f.maxPrice) qb = qb.lte("price", parseFloat(f.maxPrice));

    switch (f.sort) {
      case "newest":   qb = qb.order("created_at", { ascending: false }); break;
      case "oldest":   qb = qb.order("created_at", { ascending: true }); break;
      case "price_asc":  qb = qb.order("price", { ascending: true, nullsFirst: false }); break;
      case "price_desc": qb = qb.order("price", { ascending: false, nullsFirst: false }); break;
      case "popular":  qb = qb.order("view_count", { ascending: false }); break;
    }

    const { data } = await qb.limit(60);
    setListings(data ?? []);
    setResultCount((data ?? []).length);
    setLoading(false);
  }

  function openFilters() {
    setDraftFilters(filters);
    setShowFilters(true);
  }

  function applyFilters() {
    setFilters(draftFilters);
    setShowFilters(false);
  }

  function clearFilters() {
    setDraftFilters(DEFAULT_FILTERS);
    setFilters(DEFAULT_FILTERS);
    setShowFilters(false);
  }

  const handleClearAll = useCallback(() => {
    setQuery("");
    setSelectedCatSlug("");
    setFilters(DEFAULT_FILTERS);
  }, []);

  const renderItem = useCallback(
    ({ item, index }: { item: Listing; index: number }) => (
      <View style={[styles.gridItem, index % 2 === 0 ? { paddingRight: spacing.sm / 2 } : { paddingLeft: spacing.sm / 2 }]}>
        <ListingCard listing={item} />
      </View>
    ),
    [],
  );

  const activeFilterLabels = [
    filters.sort !== "newest" && SORT_OPTIONS.find(s => s.value === filters.sort)?.label,
    filters.locationId && locations.find(l => l.id === filters.locationId)?.name,
    filters.condition && CONDITIONS.find(c => c.value === filters.condition)?.label,
    (filters.minPrice || filters.maxPrice) && `€${filters.minPrice || "0"} – €${filters.maxPrice || "∞"}`,
  ].filter(Boolean) as string[];

  const ListHeader = (
    <View>
      {/* Search bar + filter button */}
      <View style={styles.searchRow}>
        <View style={styles.searchBarWrap}>
          <SearchBar
            value={query}
            onChangeText={setQuery}
            onSubmit={() => doSearch(query, selectedCatSlug, filters)}
            onClear={() => setQuery("")}
            autoFocus={false}
            placeholder="Search listings in Cyprus…"
          />
        </View>
        <TouchableOpacity style={styles.filterBtn} onPress={openFilters} activeOpacity={0.8}>
          <Ionicons
            name="options-outline"
            size={20}
            color={activeFilterCount > 0 ? colors.primary : colors.textSecondary}
          />
          {activeFilterCount > 0 && (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Active filter chips */}
      {activeFilterLabels.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.activeFiltersRow}>
          {activeFilterLabels.map((label) => (
            <View key={label} style={styles.activeFilterChip}>
              <Text style={styles.activeFilterChipText}>{label}</Text>
            </View>
          ))}
          <TouchableOpacity style={styles.clearChip} onPress={clearFilters}>
            <Ionicons name="close" size={12} color={colors.textSecondary} />
            <Text style={styles.clearChipText}>Clear</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* Category chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catScroll}>
        <TouchableOpacity
          style={[styles.catChip, !selectedCatSlug && styles.catChipActive]}
          onPress={() => setSelectedCatSlug("")}
        >
          <Text style={[styles.catText, !selectedCatSlug && styles.catTextActive]}>All</Text>
        </TouchableOpacity>
        {categories.map((cat) => (
          <TouchableOpacity
            key={cat.id}
            style={[styles.catChip, selectedCatSlug === cat.slug && styles.catChipActive]}
            onPress={() => setSelectedCatSlug(selectedCatSlug === cat.slug ? "" : cat.slug)}
          >
            <Text style={[styles.catText, selectedCatSlug === cat.slug && styles.catTextActive]}>
              {cat.icon} {cat.name}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Result count */}
      {hasSearched && !loading && (
        <View style={styles.countRow}>
          <Text style={styles.countText}>
            {query || selectedCatSlug || activeFilterCount > 0
              ? `${resultCount} result${resultCount !== 1 ? "s" : ""}`
              : "Featured & Promoted"}
          </Text>
          {(query || selectedCatSlug || activeFilterCount > 0) && (
            <TouchableOpacity onPress={handleClearAll}>
              <Text style={styles.clearText}>Clear all</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      {loading ? (
        <>{ListHeader}<View style={styles.loadingWrap}><ActivityIndicator size="large" color={colors.primary} /></View></>
      ) : listings.length === 0 && hasSearched ? (
        <>{ListHeader}<EmptyState icon="🔍" title="No listings found" description="Try adjusting your search or clearing the filters." /></>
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

      {/* ─── Filter bottom sheet ─── */}
      <Modal visible={showFilters} transparent animationType="slide" onRequestClose={() => setShowFilters(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Filters</Text>
              <TouchableOpacity onPress={() => setShowFilters(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalScroll}>

              {/* Sort */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Sort by</Text>
                <View style={styles.filterChipRow}>
                  {SORT_OPTIONS.map((opt) => (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.filterChip, draftFilters.sort === opt.value && styles.filterChipActive]}
                      onPress={() => setDraftFilters((f) => ({ ...f, sort: opt.value }))}
                      activeOpacity={0.8}
                    >
                      <Ionicons
                        name={opt.icon as any}
                        size={13}
                        color={draftFilters.sort === opt.value ? colors.primary : colors.textSecondary}
                      />
                      <Text style={[styles.filterChipText, draftFilters.sort === opt.value && styles.filterChipTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Price range */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Price range (€)</Text>
                <View style={styles.priceRow}>
                  <View style={styles.priceInputWrap}>
                    <Text style={styles.priceLabel}>Min</Text>
                    <TextInput
                      style={styles.priceInput}
                      value={draftFilters.minPrice}
                      onChangeText={(v) => setDraftFilters((f) => ({ ...f, minPrice: v.replace(/[^0-9]/g, "") }))}
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="number-pad"
                    />
                  </View>
                  <Text style={styles.priceDash}>—</Text>
                  <View style={styles.priceInputWrap}>
                    <Text style={styles.priceLabel}>Max</Text>
                    <TextInput
                      style={styles.priceInput}
                      value={draftFilters.maxPrice}
                      onChangeText={(v) => setDraftFilters((f) => ({ ...f, maxPrice: v.replace(/[^0-9]/g, "") }))}
                      placeholder="Any"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="number-pad"
                    />
                  </View>
                </View>
              </View>

              {/* Condition */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Condition</Text>
                <View style={styles.filterChipRow}>
                  {CONDITIONS.map((c) => (
                    <TouchableOpacity
                      key={c.value}
                      style={[styles.filterChip, draftFilters.condition === c.value && styles.filterChipActive]}
                      onPress={() => setDraftFilters((f) => ({ ...f, condition: f.condition === c.value ? "" : c.value }))}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.filterChipText, draftFilters.condition === c.value && styles.filterChipTextActive]}>
                        {c.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Location */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Location</Text>
                <View style={styles.filterChipRow}>
                  {locations.map((loc) => (
                    <TouchableOpacity
                      key={loc.id}
                      style={[styles.filterChip, draftFilters.locationId === loc.id && styles.filterChipActive]}
                      onPress={() => setDraftFilters((f) => ({ ...f, locationId: f.locationId === loc.id ? "" : loc.id }))}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.filterChipText, draftFilters.locationId === loc.id && styles.filterChipTextActive]}>
                        {loc.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

            </ScrollView>

            {/* Actions */}
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.clearBtn} onPress={clearFilters} activeOpacity={0.8}>
                <Text style={styles.clearBtnText}>Clear all</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.applyBtn} onPress={applyFilters} activeOpacity={0.85}>
                <Text style={styles.applyBtnText}>Show results</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },

  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  searchBarWrap: { flex: 1 },
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    ...shadow.sm,
  },
  filterBadge: {
    position: "absolute",
    top: 5,
    right: 5,
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBadgeText: { fontSize: 9, color: "#fff", fontWeight: "800" },

  activeFiltersRow: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
    flexDirection: "row",
  },
  activeFilterChip: {
    backgroundColor: colors.primaryLight,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.primaryMid,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  activeFilterChipText: { fontSize: typography.xs, color: colors.primary, fontWeight: "600" },
  clearChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderMid,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  clearChipText: { fontSize: typography.xs, color: colors.textSecondary, fontWeight: "600" },

  catScroll: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.sm },
  catChip: {
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.border,
  },
  catChipActive: { backgroundColor: colors.primaryLight, borderColor: colors.primaryMid },
  catText: { fontSize: typography.sm, color: colors.text, fontWeight: "500" },
  catTextActive: { color: colors.primary, fontWeight: "700" },

  countRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  countText: { fontSize: typography.sm, color: colors.textSecondary, fontWeight: "500" },
  clearText: { fontSize: typography.sm, color: colors.primary, fontWeight: "600" },

  gridItem: { flex: 1, paddingBottom: spacing.md },
  listContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },
  loadingWrap: { flex: 1, alignItems: "center", justifyContent: "center" },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    maxHeight: "85%",
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderMid,
    alignSelf: "center",
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: { fontSize: typography.lg, fontWeight: "700", color: colors.text },
  modalScroll: { padding: spacing.lg, gap: spacing.xl },

  filterSection: { gap: spacing.md },
  filterSectionTitle: { fontSize: typography.sm, fontWeight: "700", color: colors.text },
  filterChipRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderMid,
  },
  filterChipActive: { backgroundColor: colors.primaryLight, borderColor: colors.primaryMid },
  filterChipText: { fontSize: typography.sm, color: colors.text, fontWeight: "500" },
  filterChipTextActive: { color: colors.primary, fontWeight: "700" },

  priceRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  priceDash: { fontSize: typography.xl, color: colors.textMuted, fontWeight: "300" },
  priceInputWrap: { flex: 1, gap: 4 },
  priceLabel: { fontSize: typography.xs, color: colors.textMuted, fontWeight: "600" },
  priceInput: {
    backgroundColor: colors.background,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderMid,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    fontSize: typography.base,
    color: colors.text,
  },

  modalActions: {
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  clearBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderMid,
    alignItems: "center",
  },
  clearBtnText: { fontSize: typography.base, fontWeight: "600", color: colors.textSecondary },
  applyBtn: {
    flex: 2,
    paddingVertical: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    alignItems: "center",
    ...shadow.sm,
  },
  applyBtnText: { fontSize: typography.base, fontWeight: "700", color: "#fff" },
});
