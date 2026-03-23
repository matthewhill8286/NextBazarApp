import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { useTheme } from "@/hooks/use-theme";

interface Props {
  icon?: string;
  title: string;
  description?: string;
}

export default function EmptyState({ icon = "🔍", title, description }: Props) {
  const colors = useTheme();

  return (
    <View style={styles.container}>
      <Text style={styles.icon}>{icon}</Text>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      {description && (
        <Text style={[styles.description, { color: colors.textSecondary }]}>
          {description}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32, // spacing.xxxl
    paddingVertical: 64, // spacing.xxxl * 2
  },
  icon: {
    fontSize: 48,
    marginBottom: 16, // spacing.lg
  },
  title: {
    fontSize: 17, // typography.lg
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 8, // spacing.sm
  },
  description: {
    fontSize: 15, // typography.base
    textAlign: "center",
    lineHeight: 22,
  },
});
