import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';
import { colors, spacing, radius, typography } from '@/constants/theme';
import type { Conversation, Message } from '@/lib/types';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const listRef = useRef<FlatList>(null);

  // ---------- Load conversation + messages ----------
  useEffect(() => {
    if (!id || !user) return;

    async function load() {
      const [convRes, msgRes] = await Promise.all([
        supabase
          .from('conversations')
          .select(`
            *,
            listings:listing_id ( id, title, slug, primary_image_url ),
            buyer:buyer_id ( id, display_name, avatar_url ),
            seller:seller_id ( id, display_name, avatar_url )
          `)
          .eq('id', id)
          .single(),
        supabase
          .from('messages')
          .select('*')
          .eq('conversation_id', id)
          .order('created_at', { ascending: true }),
      ]);

      if (convRes.error || !convRes.data) {
        Alert.alert('Error', 'Conversation not found.');
        router.back();
        return;
      }
      setConversation(convRes.data as Conversation);
      if (msgRes.data) setMessages(msgRes.data as Message[]);
      setLoading(false);

      // Mark as read
      markRead(convRes.data as Conversation);
    }

    load();
  }, [id, user]);

  // ---------- Real-time subscription ----------
  useEffect(() => {
    if (!id) return;
    const channel = supabase
      .channel(`chat-${id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${id}`,
        },
        (payload) => {
          const newMsg = payload.new as Message;
          setMessages((prev) => {
            // Avoid duplicates (optimistic update may have already added it)
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
          // Update conversation last_message in header
          setConversation((prev) =>
            prev ? { ...prev, last_message: newMsg.body, last_message_at: newMsg.created_at } : prev
          );
          // Mark as read if the message is from the other party
          if (newMsg.sender_id !== user?.id) {
            markRead(null);
          }
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id, user]);

  // Scroll to bottom when messages change
  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [messages.length]);

  async function markRead(conv: Conversation | null) {
    if (!id || !user) return;
    const c = conv ?? conversation;
    if (!c) return;
    const isBuyer = c.buyer_id === user.id;
    await supabase
      .from('conversations')
      .update(isBuyer ? { buyer_unread: 0 } : { seller_unread: 0 })
      .eq('id', id);
  }

  // ---------- Send message ----------
  async function sendMessage() {
    const body = text.trim();
    if (!body || !user || !id || !conversation) return;
    setSending(true);
    setText('');

    const isBuyer = conversation.buyer_id === user.id;

    // Optimistic update
    const tempId = `temp-${Date.now()}`;
    const optimistic: Message = {
      id: tempId,
      conversation_id: id,
      sender_id: user.id,
      body,
      read_at: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);

    // Insert message
    const { data: inserted, error } = await supabase
      .from('messages')
      .insert({ conversation_id: id, sender_id: user.id, body })
      .select()
      .single();

    if (error) {
      Alert.alert('Error', 'Failed to send message.');
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setText(body);
      setSending(false);
      return;
    }

    // Replace optimistic with real message
    setMessages((prev) => prev.map((m) => (m.id === tempId ? (inserted as Message) : m)));

    // Update conversation: last_message + increment other party's unread
    const updatePayload: Record<string, unknown> = {
      last_message: body,
      last_message_at: inserted.created_at,
    };
    if (isBuyer) {
      updatePayload.seller_unread = (conversation.seller_unread ?? 0) + 1;
    } else {
      updatePayload.buyer_unread = (conversation.buyer_unread ?? 0) + 1;
    }
    await supabase.from('conversations').update(updatePayload).eq('id', id);

    // Fire-and-forget push notification to the recipient
    supabase.functions.invoke('send-push-notification', {
      body: { conversationId: id, senderId: user.id, body },
    });

    setSending(false);
  }

  // ---------- Render ----------
  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  const isBuyer = conversation?.buyer_id === user?.id;
  const other = isBuyer ? conversation?.seller : conversation?.buyer;

  const otherInitials = other?.display_name
    ?.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) ?? '?';

  function renderMessage({ item }: { item: Message }) {
    const isMe = item.sender_id === user?.id;
    return (
      <View style={[styles.msgRow, isMe ? styles.msgRowMe : styles.msgRowThem]}>
        {!isMe && (
          <View style={styles.msgAvatar}>
            {other?.avatar_url ? (
              <Image source={{ uri: other.avatar_url }} style={styles.msgAvatarImg} contentFit="cover" />
            ) : (
              <Text style={styles.msgAvatarInitial}>{otherInitials}</Text>
            )}
          </View>
        )}
        <View style={[styles.bubble, isMe ? styles.bubbleMe : styles.bubbleThem]}>
          <Text style={[styles.bubbleText, isMe ? styles.bubbleTextMe : styles.bubbleTextThem]}>
            {item.body}
          </Text>
          <Text style={[styles.bubbleTime, isMe ? styles.bubbleTimeMe : styles.bubbleTimeThem]}>
            {formatTime(item.created_at)}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <Ionicons name="chevron-back" size={24} color={colors.primary} />
        </TouchableOpacity>
        <View style={styles.headerAvatar}>
          {other?.avatar_url ? (
            <Image source={{ uri: other.avatar_url }} style={styles.headerAvatarImg} contentFit="cover" />
          ) : (
            <Text style={styles.headerAvatarInitial}>{otherInitials}</Text>
          )}
        </View>
        <View style={styles.headerInfo}>
          <Text style={styles.headerName} numberOfLines={1}>
            {other?.display_name ?? 'User'}
          </Text>
          {conversation?.listings?.title && (
            <Text style={styles.headerListing} numberOfLines={1}>
              Re: {conversation.listings.title}
            </Text>
          )}
        </View>
        {conversation?.listings?.slug && (
          <TouchableOpacity
            onPress={() => router.push(`/listing/${conversation!.listings!.slug}` as any)}
            hitSlop={8}
          >
            <Ionicons name="open-outline" size={20} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Messages */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          contentContainerStyle={styles.msgList}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            <View style={styles.emptyChat}>
              <Text style={styles.emptyChatText}>
                Send a message to start the conversation
              </Text>
            </View>
          }
        />

        {/* Input bar */}
        <View style={styles.inputBar}>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={setText}
            placeholder="Message..."
            placeholderTextColor={colors.textMuted}
            multiline
            maxLength={1000}
            returnKeyType="default"
          />
          <TouchableOpacity
            style={[styles.sendBtn, (!text.trim() || sending) && styles.sendBtnDisabled]}
            onPress={sendMessage}
            disabled={!text.trim() || sending}
            activeOpacity={0.8}
          >
            {sending ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="send" size={18} color="#fff" />
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  if (isToday) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) +
    ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: { padding: 4 },
  headerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primaryMid,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  headerAvatarImg: { width: '100%', height: '100%' },
  headerAvatarInitial: { fontSize: 14, fontWeight: '700', color: colors.primary },
  headerInfo: { flex: 1 },
  headerName: { fontSize: typography.base, fontWeight: '700', color: colors.text },
  headerListing: { fontSize: typography.xs, color: colors.primary, fontWeight: '500' },

  // Messages list
  msgList: { padding: spacing.md, gap: 8, paddingBottom: spacing.lg },

  emptyChat: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxxl,
  },
  emptyChatText: {
    fontSize: typography.sm,
    color: colors.textMuted,
    textAlign: 'center',
  },

  // Message rows
  msgRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    marginVertical: 2,
  },
  msgRowMe: { justifyContent: 'flex-end' },
  msgRowThem: { justifyContent: 'flex-start' },

  msgAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primaryMid,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  msgAvatarImg: { width: '100%', height: '100%' },
  msgAvatarInitial: { fontSize: 10, fontWeight: '700', color: colors.primary },

  bubble: {
    maxWidth: '75%',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    gap: 3,
  },
  bubbleMe: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 4,
  },
  bubbleThem: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 4,
  },
  bubbleText: { fontSize: typography.base, lineHeight: 20 },
  bubbleTextMe: { color: '#fff' },
  bubbleTextThem: { color: colors.text },
  bubbleTime: { fontSize: 10, alignSelf: 'flex-end' },
  bubbleTimeMe: { color: 'rgba(255,255,255,0.65)' },
  bubbleTimeThem: { color: colors.textMuted },

  // Input bar
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  input: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 10 : 7,
    fontSize: typography.base,
    color: colors.text,
    maxHeight: 120,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sendBtnDisabled: { backgroundColor: colors.border },
});
