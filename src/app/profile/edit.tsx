import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';
import { colors, spacing, radius, typography, shadow } from '@/constants/theme';

interface ProfileForm {
  display_name: string;
  whatsapp_number: string;
  telegram_username: string;
}

export default function EditProfileScreen() {
  const { user } = useAuth();
  const [form, setForm] = useState<ProfileForm>({
    display_name: '',
    whatsapp_number: '',
    telegram_username: '',
  });
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [newAvatar, setNewAvatar] = useState<string | null>(null); // local URI
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('profiles')
      .select('display_name, avatar_url, whatsapp_number, telegram_username')
      .eq('id', user.id)
      .single()
      .then(({ data }) => {
        if (data) {
          setForm({
            display_name: data.display_name ?? '',
            whatsapp_number: data.whatsapp_number ?? '',
            telegram_username: data.telegram_username ?? '',
          });
          setAvatarUrl(data.avatar_url);
        }
        setLoading(false);
      });
  }, [user]);

  async function pickAvatar() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission required', 'Please allow access to your photo library.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      setNewAvatar(result.assets[0].uri);
    }
  }

  async function uploadAvatar(uri: string): Promise<string | null> {
    try {
      const response = await fetch(uri);
      const blob = await response.blob();
      const ext = uri.split('.').pop() ?? 'jpg';
      const path = `avatars/${user!.id}.${ext}`;

      const { error } = await supabase.storage
        .from('listing-images')
        .upload(path, blob, { upsert: true, contentType: `image/${ext}` });

      if (error) throw error;

      const { data: { publicUrl } } = supabase.storage
        .from('listing-images')
        .getPublicUrl(path);

      return publicUrl;
    } catch {
      return null;
    }
  }

  async function handleSave() {
    if (!user) return;
    if (!form.display_name.trim()) {
      Alert.alert('Required', 'Please enter a display name.');
      return;
    }

    setSaving(true);

    let finalAvatarUrl = avatarUrl;
    if (newAvatar) {
      const uploaded = await uploadAvatar(newAvatar);
      if (uploaded) finalAvatarUrl = uploaded;
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        display_name: form.display_name.trim(),
        whatsapp_number: form.whatsapp_number.trim() || null,
        telegram_username: form.telegram_username.replace('@', '').trim() || null,
        avatar_url: finalAvatarUrl,
      })
      .eq('id', user.id);

    setSaving(false);

    if (error) {
      Alert.alert('Error', 'Failed to save profile. Please try again.');
      return;
    }

    router.back();
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  const displayAvatar = newAvatar ?? avatarUrl;
  const initials = form.display_name
    ?.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2) ||
    user?.email?.[0].toUpperCase() || '?';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="chevron-back" size={24} color={colors.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Edit Profile</Text>
          <TouchableOpacity
            onPress={handleSave}
            disabled={saving}
            style={styles.saveBtn}
            activeOpacity={0.8}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.saveBtnText}>Save</Text>
            )}
          </TouchableOpacity>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          {/* Avatar */}
          <View style={styles.avatarSection}>
            <TouchableOpacity onPress={pickAvatar} activeOpacity={0.8} style={styles.avatarWrap}>
              {displayAvatar ? (
                <Image source={{ uri: displayAvatar }} style={styles.avatar} contentFit="cover" />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarInitial}>{initials}</Text>
                </View>
              )}
              <View style={styles.avatarEditBadge}>
                <Ionicons name="camera" size={14} color="#fff" />
              </View>
            </TouchableOpacity>
            <Text style={styles.avatarHint}>Tap to change photo</Text>
          </View>

          {/* Form */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Personal Info</Text>

            <View style={styles.field}>
              <Text style={styles.label}>Display Name *</Text>
              <TextInput
                style={styles.input}
                value={form.display_name}
                onChangeText={(v) => setForm((f) => ({ ...f, display_name: v }))}
                placeholder="Your name"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="words"
                maxLength={60}
              />
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Contact Details</Text>
            <Text style={styles.sectionSub}>
              These are shown to buyers when they view your listings.
            </Text>

            <View style={styles.field}>
              <Text style={styles.label}>WhatsApp Number</Text>
              <View style={styles.inputRow}>
                <Ionicons name="logo-whatsapp" size={18} color="#25d366" style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, styles.inputWithIcon]}
                  value={form.whatsapp_number}
                  onChangeText={(v) => setForm((f) => ({ ...f, whatsapp_number: v }))}
                  placeholder="+357 99 000000"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="phone-pad"
                  maxLength={20}
                />
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Telegram Username</Text>
              <View style={styles.inputRow}>
                <Ionicons name="paper-plane-outline" size={18} color="#2AABEE" style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, styles.inputWithIcon]}
                  value={form.telegram_username}
                  onChangeText={(v) => setForm((f) => ({ ...f, telegram_username: v }))}
                  placeholder="@username"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={32}
                />
              </View>
            </View>
          </View>

          <View style={{ height: spacing.xxxl }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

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
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: 8,
    minWidth: 60,
    alignItems: 'center',
    ...shadow.sm,
  },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: typography.sm },

  body: {
    padding: spacing.lg,
    gap: spacing.md,
  },

  avatarSection: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  avatarWrap: { position: 'relative' },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
  },
  avatarPlaceholder: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.primaryMid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { fontSize: 36, fontWeight: '700', color: colors.primary },
  avatarEditBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.background,
  },
  avatarHint: { fontSize: typography.xs, color: colors.textMuted },

  card: {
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

  field: { gap: 6 },
  label: { fontSize: typography.sm, fontWeight: '600', color: colors.textSecondary },
  input: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 12 : 9,
    fontSize: typography.base,
    color: colors.text,
  },
  inputRow: { position: 'relative' },
  inputIcon: {
    position: 'absolute',
    left: 12,
    top: Platform.OS === 'ios' ? 12 : 9,
    zIndex: 1,
  },
  inputWithIcon: { paddingLeft: 40 },
});
