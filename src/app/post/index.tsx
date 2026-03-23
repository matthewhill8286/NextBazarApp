import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Image,
  Modal,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth-context';
import { colors, spacing, radius, typography, shadow } from '@/constants/theme';
import { aiAutofill, aiDescribe, aiPricing, type PricingResult } from '@/lib/ai';
import type { Category, Location } from '@/lib/types';

const CONDITIONS = [
  { value: 'new', label: 'New' },
  { value: 'like_new', label: 'Like New' },
  { value: 'good', label: 'Good' },
  { value: 'fair', label: 'Fair' },
  { value: 'poor', label: 'Poor' },
];

const PRICE_TYPES = [
  { value: 'fixed', label: 'Fixed Price' },
  { value: 'negotiable', label: 'Negotiable' },
  { value: 'free', label: 'Free' },
  { value: 'contact', label: 'Contact for Price' },
];

const CONFIDENCE_COLOR: Record<string, string> = {
  high: colors.green,
  medium: colors.amber,
  low: colors.textMuted,
};

type PhotoAsset = { uri: string; base64?: string | null };

export default function PostListingScreen() {
  const { user } = useAuth();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [condition, setCondition] = useState('');
  const [priceType, setPriceType] = useState<'fixed' | 'negotiable' | 'free' | 'contact'>('fixed');
  const [price, setPrice] = useState('');
  const [photos, setPhotos] = useState<PhotoAsset[]>([]);

  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // AI states
  const [autofilling, setAutofilling] = useState(false);
  const [describing, setDescribing] = useState(false);
  const [pricing, setPricing] = useState(false);
  const [pricingResult, setPricingResult] = useState<PricingResult | null>(null);
  const [showPricingModal, setShowPricingModal] = useState(false);

  useEffect(() => {
    if (!user) {
      router.replace('/auth/login' as any);
      return;
    }
    Promise.all([
      supabase.from('categories').select('id, name, slug, icon').order('name'),
      supabase.from('locations').select('id, name, slug').order('name'),
    ]).then(([catRes, locRes]) => {
      if (catRes.data) setCategories(catRes.data);
      if (locRes.data) setLocations(locRes.data);
    });
  }, [user]);

  async function pickPhoto() {
    if (photos.length >= 8) {
      Alert.alert('Max photos', 'You can upload up to 8 photos.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      selectionLimit: 8 - photos.length,
      quality: 0.8,
      base64: true,
    });
    if (!result.canceled) {
      const picked = result.assets.map((a) => ({ uri: a.uri, base64: a.base64 }));
      setPhotos((prev) => [...prev, ...picked].slice(0, 8));
    }
  }

  function removePhoto(index: number) {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  async function uploadPhoto(asset: PhotoAsset, listingId: string, order: number): Promise<string | null> {
    if (!asset.base64) return null;
    const ext = asset.uri.split('.').pop()?.toLowerCase() ?? 'jpg';
    const path = `listings/${listingId}/${order}.${ext}`;
    const contentType = ext === 'png' ? 'image/png' : 'image/jpeg';

    const bytes = Uint8Array.from(atob(asset.base64), (c) => c.charCodeAt(0));
    const { error } = await supabase.storage
      .from('listing-images')
      .upload(path, bytes, { contentType, upsert: true });

    if (error) return null;

    const { data } = supabase.storage.from('listing-images').getPublicUrl(path);
    return data.publicUrl;
  }

  // ─── AI: Autofill from first photo ───────────────────────────────────────
  async function handleAutofill() {
    if (photos.length === 0) {
      Alert.alert('Add a photo first', 'Upload at least one photo so AI can analyze it.');
      return;
    }
    setAutofilling(true);
    try {
      // Upload the first photo temporarily to get a public URL
      const firstPhoto = photos[0];
      const ext = firstPhoto.uri.split('.').pop()?.toLowerCase() ?? 'jpg';
      const tmpPath = `tmp/${user!.id}/${Date.now()}.${ext}`;
      const contentType = ext === 'png' ? 'image/png' : 'image/jpeg';

      let imageUrl = firstPhoto.uri;

      // Try to upload for a public URL (edge function needs public URL to call OpenAI vision)
      if (firstPhoto.base64) {
        const bytes = Uint8Array.from(atob(firstPhoto.base64), (c) => c.charCodeAt(0));
        const { error: uploadError } = await supabase.storage
          .from('listing-images')
          .upload(tmpPath, bytes, { contentType, upsert: true });
        if (!uploadError) {
          const { data } = supabase.storage.from('listing-images').getPublicUrl(tmpPath);
          imageUrl = data.publicUrl;
        }
      }

      const result = await aiAutofill(imageUrl);

      // Populate fields
      if (result.title) setTitle(result.title);
      if (result.description) setDescription(result.description);
      if (result.category_id) {
        setCategoryId(result.category_id);
      } else if (result.category_slug) {
        const matched = categories.find((c) => c.slug === result.category_slug);
        if (matched) setCategoryId(matched.id);
      }
      if (result.condition) setCondition(result.condition);
      if (result.suggested_price && result.suggested_price > 0) {
        setPriceType('fixed');
        setPrice(String(result.suggested_price));
      }

      Alert.alert('Done!', 'Fields filled from your photo. Review and adjust before posting.');
    } catch (err: any) {
      Alert.alert('AI Error', err?.message || 'Could not analyze image. Please try again.');
    } finally {
      setAutofilling(false);
    }
  }

  // ─── AI: Write description ────────────────────────────────────────────────
  async function handleDescribe() {
    if (!title.trim()) {
      Alert.alert('Add a title first', 'Enter a title so AI knows what to describe.');
      return;
    }
    setDescribing(true);
    try {
      const categoryName = categories.find((c) => c.id === categoryId)?.name;
      const firstPhotoUrl = photos.length > 0 ? photos[0].uri : undefined;

      const result = await aiDescribe({
        title: title.trim(),
        category: categoryName,
        condition: condition || undefined,
        price: price || undefined,
        imageUrl: firstPhotoUrl,
      });

      if (result.description) {
        setDescription(result.description);
      }
    } catch (err: any) {
      Alert.alert('AI Error', err?.message || 'Could not generate description. Please try again.');
    } finally {
      setDescribing(false);
    }
  }

  // ─── AI: Pricing guide ────────────────────────────────────────────────────
  async function handlePricing() {
    if (!title.trim()) {
      Alert.alert('Add a title first', 'Enter a title so AI can research market prices.');
      return;
    }
    setPricing(true);
    try {
      const result = await aiPricing({
        title: title.trim(),
        categoryId: categoryId || undefined,
        condition: condition || undefined,
      });
      setPricingResult(result);
      setShowPricingModal(true);
    } catch (err: any) {
      Alert.alert('AI Error', err?.message || 'Could not fetch pricing data. Please try again.');
    } finally {
      setPricing(false);
    }
  }

  function applyPriceSuggestion(value: number) {
    setPriceType('fixed');
    setPrice(String(value));
    setShowPricingModal(false);
  }

  async function handleSubmit() {
    if (!title.trim()) { Alert.alert('Required', 'Please enter a title.'); return; }
    if (!categoryId) { Alert.alert('Required', 'Please select a category.'); return; }
    if (!locationId) { Alert.alert('Required', 'Please select a location.'); return; }
    if (priceType === 'fixed' && !price.trim()) { Alert.alert('Required', 'Please enter a price.'); return; }

    setSubmitting(true);

    const slug = `${title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now()}`;

    const parsedPrice = priceType === 'fixed' || priceType === 'negotiable'
      ? parseFloat(price) || null
      : null;

    const { data: listing, error: listingError } = await supabase
      .from('listings')
      .insert({
        title: title.trim(),
        slug,
        description: description.trim() || null,
        category_id: categoryId,
        location_id: locationId || null,
        condition: condition || null,
        price_type: priceType,
        price: parsedPrice,
        currency: 'EUR',
        status: 'active',
        user_id: user!.id,
      })
      .select('id, slug')
      .single();

    if (listingError || !listing) {
      setSubmitting(false);
      Alert.alert('Error', listingError?.message ?? 'Failed to create listing. Please try again.');
      return;
    }

    let primaryImageUrl: string | null = null;
    for (let i = 0; i < photos.length; i++) {
      const url = await uploadPhoto(photos[i], listing.id, i);
      if (url) {
        await supabase.from('listing_images').insert({
          listing_id: listing.id,
          url,
          thumbnail_url: url,
          sort_order: i,
        });
        if (i === 0) primaryImageUrl = url;
      }
    }

    if (primaryImageUrl) {
      await supabase
        .from('listings')
        .update({ primary_image_url: primaryImageUrl })
        .eq('id', listing.id);
    }

    setSubmitting(false);
    router.replace(`/listing/${listing.slug}` as any);
  }

  const showPriceInput = priceType === 'fixed' || priceType === 'negotiable';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Post a Listing</Text>
          <View style={{ width: 22 }} />
        </View>

        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ─── Photos ─── */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Photos</Text>
            <Text style={styles.sectionSub}>Add up to 8 photos. First photo is the cover.</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.photoRow}>
              {photos.map((photo, i) => (
                <View key={i} style={styles.photoThumb}>
                  <Image source={{ uri: photo.uri }} style={styles.photoImg} />
                  {i === 0 && (
                    <View style={styles.coverBadge}>
                      <Text style={styles.coverBadgeText}>Cover</Text>
                    </View>
                  )}
                  <TouchableOpacity
                    style={styles.photoRemove}
                    onPress={() => removePhoto(i)}
                    hitSlop={4}
                  >
                    <Ionicons name="close-circle" size={20} color="#fff" />
                  </TouchableOpacity>
                </View>
              ))}
              {photos.length < 8 && (
                <TouchableOpacity style={styles.photoAdd} onPress={pickPhoto}>
                  <Ionicons name="camera-outline" size={28} color={colors.primary} />
                  <Text style={styles.photoAddText}>Add</Text>
                </TouchableOpacity>
              )}
            </ScrollView>

            {/* AI Autofill button */}
            <TouchableOpacity
              style={[styles.aiBtn, autofilling && styles.aiBtnLoading]}
              onPress={handleAutofill}
              disabled={autofilling}
              activeOpacity={0.8}
            >
              {autofilling ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Ionicons name="sparkles" size={16} color={colors.primary} />
              )}
              <Text style={styles.aiBtnText}>
                {autofilling ? 'Analyzing photo…' : 'Auto-fill with AI'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* ─── Basic info ─── */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Details</Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Title <Text style={styles.required}>*</Text></Text>
              <TextInput
                style={styles.input}
                value={title}
                onChangeText={setTitle}
                placeholder="e.g. iPhone 14 Pro, 256GB"
                placeholderTextColor={colors.textMuted}
                maxLength={120}
                returnKeyType="next"
              />
              <Text style={styles.charCount}>{title.length}/120</Text>
            </View>

            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Description</Text>
                <TouchableOpacity
                  style={[styles.aiInlineBtn, describing && styles.aiBtnLoading]}
                  onPress={handleDescribe}
                  disabled={describing}
                  activeOpacity={0.8}
                >
                  {describing ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Ionicons name="sparkles" size={13} color={colors.primary} />
                  )}
                  <Text style={styles.aiInlineBtnText}>
                    {describing ? 'Writing…' : 'Write with AI'}
                  </Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={[styles.input, styles.textarea]}
                value={description}
                onChangeText={setDescription}
                placeholder="Describe your item — condition, features, reason for selling…"
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={4}
                maxLength={2000}
                textAlignVertical="top"
              />
            </View>
          </View>

          {/* ─── Category ─── */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Category <Text style={styles.required}>*</Text></Text>
            <View style={styles.chipGrid}>
              {categories.map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.chip, categoryId === cat.id && styles.chipActive]}
                  onPress={() => setCategoryId(cat.id)}
                >
                  <Text style={[styles.chipText, categoryId === cat.id && styles.chipTextActive]}>
                    {cat.icon} {cat.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* ─── Condition ─── */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Condition</Text>
            <View style={styles.chipRow}>
              {CONDITIONS.map((c) => (
                <TouchableOpacity
                  key={c.value}
                  style={[styles.chip, condition === c.value && styles.chipActive]}
                  onPress={() => setCondition(condition === c.value ? '' : c.value)}
                >
                  <Text style={[styles.chipText, condition === c.value && styles.chipTextActive]}>
                    {c.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* ─── Price ─── */}
          <View style={styles.section}>
            <View style={styles.labelRow}>
              <Text style={styles.sectionTitle}>Price</Text>
              <TouchableOpacity
                style={[styles.aiInlineBtn, pricing && styles.aiBtnLoading]}
                onPress={handlePricing}
                disabled={pricing}
                activeOpacity={0.8}
              >
                {pricing ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Ionicons name="sparkles" size={13} color={colors.primary} />
                )}
                <Text style={styles.aiInlineBtnText}>
                  {pricing ? 'Researching…' : 'Get price guide'}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={styles.chipRow}>
              {PRICE_TYPES.map((pt) => (
                <TouchableOpacity
                  key={pt.value}
                  style={[styles.chip, priceType === pt.value && styles.chipActive]}
                  onPress={() => setPriceType(pt.value as typeof priceType)}
                >
                  <Text style={[styles.chipText, priceType === pt.value && styles.chipTextActive]}>
                    {pt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {showPriceInput && (
              <View style={[styles.fieldGroup, { marginTop: spacing.md }]}>
                <Text style={styles.label}>Amount (€)</Text>
                <TextInput
                  style={styles.input}
                  value={price}
                  onChangeText={setPrice}
                  placeholder="0.00"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                />
              </View>
            )}
          </View>

          {/* ─── Location ─── */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Location <Text style={styles.required}>*</Text></Text>
            <View style={styles.chipGrid}>
              {locations.map((loc) => (
                <TouchableOpacity
                  key={loc.id}
                  style={[styles.chip, locationId === loc.id && styles.chipActive]}
                  onPress={() => setLocationId(locationId === loc.id ? '' : loc.id)}
                >
                  <Text style={[styles.chipText, locationId === loc.id && styles.chipTextActive]}>
                    {loc.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* ─── Submit ─── */}
          <TouchableOpacity
            style={[styles.submitBtn, submitting && styles.submitBtnDisabled]}
            onPress={handleSubmit}
            disabled={submitting}
            activeOpacity={0.85}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={20} color="#fff" />
                <Text style={styles.submitText}>Post Listing</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={{ height: spacing.xxxl }} />
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ─── Pricing Modal ─── */}
      <Modal
        visible={showPricingModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowPricingModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <Ionicons name="sparkles" size={18} color={colors.primary} />
                <Text style={styles.modalTitle}>AI Price Guide</Text>
              </View>
              <TouchableOpacity onPress={() => setShowPricingModal(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {pricingResult && (
              <ScrollView showsVerticalScrollIndicator={false}>
                {/* Market summary */}
                <Text style={styles.marketSummary}>{pricingResult.market_summary}</Text>

                {/* Market data pill */}
                {pricingResult.market.similar_count > 0 && (
                  <View style={styles.marketPill}>
                    <Ionicons name="bar-chart-outline" size={13} color={colors.textSecondary} />
                    <Text style={styles.marketPillText}>
                      Based on {pricingResult.market.similar_count} similar listings
                      {pricingResult.market.avg_price
                        ? ` · avg €${pricingResult.market.avg_price}`
                        : ''}
                    </Text>
                  </View>
                )}

                {/* Confidence badge */}
                <View style={[styles.confidenceBadge, { backgroundColor: CONFIDENCE_COLOR[pricingResult.confidence] + '20' }]}>
                  <View style={[styles.confidenceDot, { backgroundColor: CONFIDENCE_COLOR[pricingResult.confidence] }]} />
                  <Text style={[styles.confidenceText, { color: CONFIDENCE_COLOR[pricingResult.confidence] }]}>
                    {pricingResult.confidence.charAt(0).toUpperCase() + pricingResult.confidence.slice(1)} confidence
                  </Text>
                </View>

                {/* Three price tiers */}
                <View style={styles.priceTiers}>
                  <TouchableOpacity
                    style={[styles.priceTier, styles.priceTierQuick]}
                    onPress={() => applyPriceSuggestion(pricingResult.price_low)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.priceTierLabel}>Quick Sale</Text>
                    <Text style={styles.priceTierAmount}>€{pricingResult.price_low}</Text>
                    <Text style={styles.priceTierHint}>Sell faster</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.priceTier, styles.priceTierRecommended]}
                    onPress={() => applyPriceSuggestion(pricingResult.suggested_price)}
                    activeOpacity={0.8}
                  >
                    <View style={styles.recommendedBadge}>
                      <Text style={styles.recommendedBadgeText}>Recommended</Text>
                    </View>
                    <Text style={[styles.priceTierLabel, { color: '#fff' }]}>Best Value</Text>
                    <Text style={[styles.priceTierAmount, { color: '#fff' }]}>€{pricingResult.suggested_price}</Text>
                    <Text style={[styles.priceTierHint, { color: 'rgba(255,255,255,0.7)' }]}>Best balance</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.priceTier, styles.priceTierPremium]}
                    onPress={() => applyPriceSuggestion(pricingResult.price_high)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.priceTierLabel}>Premium</Text>
                    <Text style={styles.priceTierAmount}>€{pricingResult.price_high}</Text>
                    <Text style={styles.priceTierHint}>More patience</Text>
                  </TouchableOpacity>
                </View>

                {/* Reasoning */}
                <View style={styles.reasoningBox}>
                  <Text style={styles.reasoningTitle}>Why this price?</Text>
                  <Text style={styles.reasoningText}>{pricingResult.reasoning}</Text>
                </View>

                {/* Tips */}
                {pricingResult.tips?.length > 0 && (
                  <View style={styles.tipsBox}>
                    <Text style={styles.tipsTitle}>Tips to sell faster</Text>
                    {pricingResult.tips.map((tip, i) => (
                      <View key={i} style={styles.tipRow}>
                        <Ionicons name="checkmark-circle" size={15} color={colors.green} />
                        <Text style={styles.tipText}>{tip}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <View style={{ height: spacing.xl }} />
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    fontSize: typography.lg,
    fontWeight: '700',
    color: colors.text,
  },
  scroll: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  section: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
    ...shadow.sm,
  },
  sectionTitle: {
    fontSize: typography.base,
    fontWeight: '700',
    color: colors.text,
  },
  sectionSub: {
    fontSize: typography.xs,
    color: colors.textMuted,
    marginTop: -spacing.sm,
  },
  fieldGroup: { gap: spacing.xs },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: typography.sm,
    fontWeight: '600',
    color: colors.text,
  },
  required: { color: colors.red },
  charCount: {
    fontSize: typography.xs,
    color: colors.textMuted,
    textAlign: 'right',
  },
  input: {
    backgroundColor: colors.background,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderMid,
    paddingHorizontal: spacing.md,
    paddingVertical: 13,
    fontSize: typography.base,
    color: colors.text,
  },
  textarea: {
    minHeight: 100,
    paddingTop: 13,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderMid,
  },
  chipActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primaryMid,
  },
  chipText: {
    fontSize: typography.sm,
    color: colors.text,
    fontWeight: '500',
  },
  chipTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  photoRow: {
    flexDirection: 'row',
  },
  photoThumb: {
    width: 90,
    height: 90,
    borderRadius: radius.lg,
    marginRight: spacing.sm,
    position: 'relative',
    overflow: 'hidden',
  },
  photoImg: {
    width: '100%',
    height: '100%',
    borderRadius: radius.lg,
  },
  coverBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  coverBadgeText: {
    fontSize: 9,
    color: '#fff',
    fontWeight: '700',
  },
  photoRemove: {
    position: 'absolute',
    top: 3,
    right: 3,
  },
  photoAdd: {
    width: 90,
    height: 90,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.primaryMid,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
    gap: 4,
  },
  photoAddText: {
    fontSize: typography.xs,
    color: colors.primary,
    fontWeight: '600',
  },

  // AI Buttons
  aiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: 11,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.primaryMid,
    backgroundColor: colors.primaryLight,
  },
  aiBtnLoading: { opacity: 0.7 },
  aiBtnText: {
    fontSize: typography.sm,
    color: colors.primary,
    fontWeight: '600',
  },
  aiInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.primaryMid,
    backgroundColor: colors.primaryLight,
  },
  aiInlineBtnText: {
    fontSize: typography.xs,
    color: colors.primary,
    fontWeight: '600',
  },

  // Submit
  submitBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingVertical: 16,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    ...shadow.md,
  },
  submitBtnDisabled: { opacity: 0.7 },
  submitText: {
    color: '#fff',
    fontSize: typography.base,
    fontWeight: '700',
  },

  // Pricing Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: spacing.lg,
    maxHeight: '85%',
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderMid,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  modalTitle: {
    fontSize: typography.lg,
    fontWeight: '700',
    color: colors.text,
  },
  marketSummary: {
    fontSize: typography.sm,
    color: colors.textSecondary,
    lineHeight: 20,
    marginBottom: spacing.sm,
  },
  marketPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.background,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    alignSelf: 'flex-start',
    marginBottom: spacing.sm,
  },
  marketPillText: {
    fontSize: typography.xs,
    color: colors.textSecondary,
  },
  confidenceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    alignSelf: 'flex-start',
    marginBottom: spacing.lg,
  },
  confidenceDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  confidenceText: {
    fontSize: typography.xs,
    fontWeight: '600',
  },
  priceTiers: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  priceTier: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
    position: 'relative',
  },
  priceTierQuick: {
    backgroundColor: colors.background,
  },
  priceTierRecommended: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  priceTierPremium: {
    backgroundColor: colors.background,
  },
  priceTierLabel: {
    fontSize: typography.xs,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  priceTierAmount: {
    fontSize: typography.xl,
    fontWeight: '800',
    color: colors.text,
  },
  priceTierHint: {
    fontSize: 10,
    color: colors.textMuted,
  },
  recommendedBadge: {
    position: 'absolute',
    top: -10,
    backgroundColor: colors.amber,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  recommendedBadgeText: {
    fontSize: 9,
    color: '#fff',
    fontWeight: '700',
  },
  reasoningBox: {
    backgroundColor: colors.background,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  reasoningTitle: {
    fontSize: typography.sm,
    fontWeight: '700',
    color: colors.text,
  },
  reasoningText: {
    fontSize: typography.sm,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  tipsBox: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  tipsTitle: {
    fontSize: typography.sm,
    fontWeight: '700',
    color: colors.text,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  tipText: {
    flex: 1,
    fontSize: typography.sm,
    color: colors.textSecondary,
    lineHeight: 19,
  },
});
