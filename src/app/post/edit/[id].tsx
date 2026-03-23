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
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth-context';
import { colors, spacing, radius, typography, shadow } from '@/constants/theme';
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

type ExistingImage = { id: string; url: string; sort_order: number };
type NewPhoto = { uri: string; base64?: string | null };

export default function EditListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();

  const [loadingListing, setLoadingListing] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notFound, setNotFound] = useState(false);

  // Form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [condition, setCondition] = useState('');
  const [priceType, setPriceType] = useState<'fixed' | 'negotiable' | 'free' | 'contact'>('fixed');
  const [price, setPrice] = useState('');

  // Images
  const [existingImages, setExistingImages] = useState<ExistingImage[]>([]);
  const [removedImageIds, setRemovedImageIds] = useState<Set<string>>(new Set());
  const [newPhotos, setNewPhotos] = useState<NewPhoto[]>([]);

  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);

  // Listing slug (needed for navigation after save)
  const [listingSlug, setListingSlug] = useState('');

  useEffect(() => {
    if (!user) {
      router.replace('/auth/login' as any);
      return;
    }

    async function load() {
      const [{ data: listing }, { data: cats }, { data: locs }] = await Promise.all([
        supabase
          .from('listings')
          .select('*, listing_images(id, url, sort_order)')
          .eq('id', id)
          .eq('user_id', user!.id)
          .single(),
        supabase.from('categories').select('id, name, slug, icon').order('name'),
        supabase.from('locations').select('id, name, slug').order('name'),
      ]);

      if (!listing) { setNotFound(true); setLoadingListing(false); return; }

      setTitle(listing.title ?? '');
      setDescription(listing.description ?? '');
      setCategoryId(listing.category_id ?? '');
      setLocationId(listing.location_id ?? '');
      setCondition(listing.condition ?? '');
      setPriceType((listing.price_type as typeof priceType) ?? 'fixed');
      setPrice(listing.price != null ? String(listing.price) : '');
      setListingSlug(listing.slug ?? '');

      const sorted = [...(listing.listing_images ?? [])].sort((a, b) => a.sort_order - b.sort_order);
      setExistingImages(sorted);

      if (cats) setCategories(cats);
      if (locs) setLocations(locs);
      setLoadingListing(false);
    }

    load();
  }, [id, user]);

  function removeExistingImage(imageId: string) {
    setRemovedImageIds((prev) => new Set([...prev, imageId]));
  }

  function undoRemoveExisting(imageId: string) {
    setRemovedImageIds((prev) => {
      const next = new Set(prev);
      next.delete(imageId);
      return next;
    });
  }

  async function pickNewPhoto() {
    const totalKept = existingImages.filter((i) => !removedImageIds.has(i.id)).length;
    const totalSlots = 8 - totalKept - newPhotos.length;
    if (totalSlots <= 0) {
      Alert.alert('Max photos', 'You can have up to 8 photos total.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      selectionLimit: totalSlots,
      quality: 0.8,
      base64: true,
    });
    if (!result.canceled) {
      const picked = result.assets.map((a) => ({ uri: a.uri, base64: a.base64 }));
      setNewPhotos((prev) => [...prev, ...picked].slice(0, totalSlots));
    }
  }

  function removeNewPhoto(index: number) {
    setNewPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  async function uploadPhoto(asset: NewPhoto, startOrder: number): Promise<string | null> {
    if (!asset.base64) return null;
    const ext = asset.uri.split('.').pop()?.toLowerCase() ?? 'jpg';
    const path = `listings/${id}/${Date.now()}-${startOrder}.${ext}`;
    const contentType = ext === 'png' ? 'image/png' : 'image/jpeg';
    const bytes = Uint8Array.from(atob(asset.base64), (c) => c.charCodeAt(0));
    const { error } = await supabase.storage
      .from('listing-images')
      .upload(path, bytes, { contentType, upsert: true });
    if (error) return null;
    const { data } = supabase.storage.from('listing-images').getPublicUrl(path);
    return data.publicUrl;
  }

  async function handleSave() {
    if (!title.trim()) { Alert.alert('Required', 'Please enter a title.'); return; }
    if (!categoryId) { Alert.alert('Required', 'Please select a category.'); return; }
    if (!locationId) { Alert.alert('Required', 'Please select a location.'); return; }
    if (priceType === 'fixed' && !price.trim()) { Alert.alert('Required', 'Please enter a price.'); return; }

    setSubmitting(true);

    const parsedPrice = priceType === 'fixed' || priceType === 'negotiable'
      ? parseFloat(price) || null
      : null;

    // Update core listing fields
    const { error: updateError } = await supabase
      .from('listings')
      .update({
        title: title.trim(),
        description: description.trim() || null,
        category_id: categoryId,
        location_id: locationId || null,
        condition: condition || null,
        price_type: priceType,
        price: parsedPrice,
      })
      .eq('id', id);

    if (updateError) {
      setSubmitting(false);
      Alert.alert('Error', updateError.message);
      return;
    }

    // Delete removed images
    if (removedImageIds.size > 0) {
      await supabase
        .from('listing_images')
        .delete()
        .in('id', [...removedImageIds]);
    }

    // Upload new photos
    const keptCount = existingImages.filter((i) => !removedImageIds.has(i.id)).length;
    let firstNewUrl: string | null = null;

    for (let i = 0; i < newPhotos.length; i++) {
      const url = await uploadPhoto(newPhotos[i], keptCount + i);
      if (url) {
        await supabase.from('listing_images').insert({
          listing_id: id,
          url,
          thumbnail_url: url,
          sort_order: keptCount + i,
        });
        if (i === 0 && keptCount === 0) firstNewUrl = url;
      }
    }

    // Update primary image if needed
    const allKept = existingImages.filter((i) => !removedImageIds.has(i.id));
    const newPrimary = allKept[0]?.url ?? firstNewUrl;
    if (newPrimary) {
      await supabase.from('listings').update({ primary_image_url: newPrimary }).eq('id', id);
    }

    setSubmitting(false);
    router.replace(`/listing/${listingSlug}` as any);
  }

  const showPriceInput = priceType === 'fixed' || priceType === 'negotiable';
  const visibleExisting = existingImages.filter((i) => !removedImageIds.has(i.id));
  const pendingRemoval = existingImages.filter((i) => removedImageIds.has(i.id));

  if (loadingListing) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (notFound) {
    return (
      <View style={styles.center}>
        <Text style={{ fontSize: 40, marginBottom: spacing.lg }}>🚫</Text>
        <Text style={styles.notFoundText}>Listing not found</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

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
          <Text style={styles.headerTitle}>Edit Listing</Text>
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
            <Text style={styles.sectionSub}>Tap × to remove a photo. First photo is the cover.</Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.photoRow}>
              {/* Existing images (kept) */}
              {visibleExisting.map((img) => (
                <View key={img.id} style={styles.photoThumb}>
                  <Image source={{ uri: img.url }} style={styles.photoImg} />
                  <TouchableOpacity
                    style={styles.photoRemove}
                    onPress={() => removeExistingImage(img.id)}
                    hitSlop={4}
                  >
                    <Ionicons name="close-circle" size={20} color="#fff" />
                  </TouchableOpacity>
                </View>
              ))}

              {/* New photos */}
              {newPhotos.map((photo, i) => (
                <View key={`new-${i}`} style={styles.photoThumb}>
                  <Image source={{ uri: photo.uri }} style={styles.photoImg} />
                  <View style={styles.newBadge}><Text style={styles.newBadgeText}>NEW</Text></View>
                  <TouchableOpacity
                    style={styles.photoRemove}
                    onPress={() => removeNewPhoto(i)}
                    hitSlop={4}
                  >
                    <Ionicons name="close-circle" size={20} color="#fff" />
                  </TouchableOpacity>
                </View>
              ))}

              {/* Add button */}
              {(visibleExisting.length + newPhotos.length) < 8 && (
                <TouchableOpacity style={styles.photoAdd} onPress={pickNewPhoto}>
                  <Ionicons name="camera-outline" size={28} color={colors.primary} />
                  <Text style={styles.photoAddText}>Add</Text>
                </TouchableOpacity>
              )}
            </ScrollView>

            {/* Pending removal list */}
            {pendingRemoval.length > 0 && (
              <View style={styles.pendingBox}>
                <Text style={styles.pendingLabel}>Will be removed on save:</Text>
                {pendingRemoval.map((img) => (
                  <View key={img.id} style={styles.pendingRow}>
                    <Image source={{ uri: img.url }} style={styles.pendingThumb} />
                    <TouchableOpacity onPress={() => undoRemoveExisting(img.id)} style={styles.undoBtn}>
                      <Text style={styles.undoBtnText}>Undo</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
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
              <Text style={styles.label}>Description</Text>
              <TextInput
                style={[styles.input, styles.textarea]}
                value={description}
                onChangeText={setDescription}
                placeholder="Describe your item…"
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
            <Text style={styles.sectionTitle}>Price</Text>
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

          {/* ─── Save ─── */}
          <TouchableOpacity
            style={[styles.submitBtn, submitting && styles.submitBtnDisabled]}
            onPress={handleSave}
            disabled={submitting}
            activeOpacity={0.85}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={20} color="#fff" />
                <Text style={styles.submitText}>Save Changes</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={{ height: spacing.xxxl }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxxl },
  notFoundText: { fontSize: typography.xl, fontWeight: '700', color: colors.text, marginBottom: spacing.lg },
  backBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
  },
  backBtnText: { color: '#fff', fontWeight: '700' },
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
  headerTitle: { fontSize: typography.lg, fontWeight: '700', color: colors.text },
  scroll: { padding: spacing.lg, gap: spacing.lg },
  section: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
    ...shadow.sm,
  },
  sectionTitle: { fontSize: typography.base, fontWeight: '700', color: colors.text },
  sectionSub: { fontSize: typography.xs, color: colors.textMuted, marginTop: -spacing.sm },
  fieldGroup: { gap: spacing.xs },
  label: { fontSize: typography.sm, fontWeight: '600', color: colors.text },
  required: { color: colors.red },
  charCount: { fontSize: typography.xs, color: colors.textMuted, textAlign: 'right' },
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
  textarea: { minHeight: 100, paddingTop: 13 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderMid,
  },
  chipActive: { backgroundColor: colors.primaryLight, borderColor: colors.primaryMid },
  chipText: { fontSize: typography.sm, color: colors.text, fontWeight: '500' },
  chipTextActive: { color: colors.primary, fontWeight: '700' },
  photoRow: { flexDirection: 'row' },
  photoThumb: {
    width: 90,
    height: 90,
    borderRadius: radius.lg,
    marginRight: spacing.sm,
    position: 'relative',
    overflow: 'hidden',
  },
  photoImg: { width: '100%', height: '100%', borderRadius: radius.lg },
  photoRemove: { position: 'absolute', top: 3, right: 3 },
  newBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: colors.green,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  newBadgeText: { fontSize: 9, color: '#fff', fontWeight: '700' },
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
  photoAddText: { fontSize: typography.xs, color: colors.primary, fontWeight: '600' },
  pendingBox: {
    borderRadius: radius.md,
    backgroundColor: colors.redLight,
    padding: spacing.md,
    gap: spacing.sm,
  },
  pendingLabel: { fontSize: typography.xs, fontWeight: '600', color: colors.redDark },
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pendingThumb: { width: 40, height: 40, borderRadius: radius.sm },
  undoBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderMid,
  },
  undoBtnText: { fontSize: typography.xs, fontWeight: '600', color: colors.primary },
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
  submitText: { color: '#fff', fontSize: typography.base, fontWeight: '700' },
});
