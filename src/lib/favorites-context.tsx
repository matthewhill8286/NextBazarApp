import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth-context';

type FavoritesContextType = {
  savedIds: Set<string>;
  toggle: (listingId: string) => Promise<void>;
  isSaved: (listingId: string) => boolean;
};

const FavoritesContext = createContext<FavoritesContextType>({
  savedIds: new Set(),
  toggle: async () => {},
  isSaved: () => false,
});

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  // Load saved listing IDs when user changes
  useEffect(() => {
    if (!user) {
      setSavedIds(new Set());
      return;
    }
    supabase
      .from('listing_favorites')
      .select('listing_id')
      .eq('user_id', user.id)
      .then(({ data }) => {
        if (data) setSavedIds(new Set(data.map((r) => r.listing_id)));
      });
  }, [user]);

  const toggle = useCallback(async (listingId: string) => {
    if (!user) {
      Alert.alert(
        'Sign in to save listings',
        'Create a free account to save listings and access them anytime.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Sign in',
            onPress: () => router.push('/auth/login' as any),
          },
        ],
      );
      return;
    }

    const alreadySaved = savedIds.has(listingId);

    // Optimistic update
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (alreadySaved) {
        next.delete(listingId);
      } else {
        next.add(listingId);
      }
      return next;
    });

    if (alreadySaved) {
      await supabase
        .from('listing_favorites')
        .delete()
        .eq('user_id', user.id)
        .eq('listing_id', listingId);
    } else {
      await supabase
        .from('listing_favorites')
        .insert({ user_id: user.id, listing_id: listingId });
    }
  }, [user, savedIds]);

  const isSaved = useCallback((listingId: string) => savedIds.has(listingId), [savedIds]);

  return (
    <FavoritesContext.Provider value={{ savedIds, toggle, isSaved }}>
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  return useContext(FavoritesContext);
}
