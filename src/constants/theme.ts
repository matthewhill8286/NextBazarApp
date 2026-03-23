import { Platform } from "react-native";

export const light = {
  primary: "#2563eb",
  primaryDark: "#1d4ed8",
  primaryLight: "#eff6ff",
  primaryMid: "#dbeafe",

  background: "#f9fafb",
  surface: "#ffffff",
  border: "#f3f4f6",
  borderMid: "#e5e7eb",

  text: "#111827",
  textSecondary: "#6b7280",
  textMuted: "#9ca3af",

  amber: "#f59e0b",
  amberLight: "#fef3c7",
  amberDark: "#92400e",

  red: "#ef4444",
  redLight: "#fee2e2",
  redDark: "#991b1b",

  green: "#10b981",
  greenLight: "#d1fae5",

  purple: "#7c3aed",
  purpleLight: "#ede9fe",

  orange: "#f97316",
  orangeLight: "#fff7ed",
} as const;

export const dark = {
  primary: "#3b82f6",
  primaryDark: "#60a5fa",
  primaryLight: "#1e3a8a",
  primaryMid: "#1e40af",

  background: "#111827",
  surface: "#1f2937",
  border: "#374151",
  borderMid: "#4b5563",

  text: "#f9fafb",
  textSecondary: "#9ca3af",
  textMuted: "#6b7280",

  amber: "#fbbf24",
  amberLight: "#451a03",
  amberDark: "#f59e0b",

  red: "#f87171",
  redLight: "#450a0a",
  redDark: "#ef4444",

  green: "#34d399",
  greenLight: "#064e3b",

  purple: "#a78bfa",
  purpleLight: "#2e1065",

  orange: "#fb923c",
  orangeLight: "#431407",
} as const;

export const colors = light;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  full: 999,
} as const;

export const typography = {
  xs: 11,
  sm: 13,
  base: 15,
  lg: 17,
  xl: 20,
  xxl: 24,
  xxxl: 30,
} as const;

export const shadow = {
  sm: Platform.select({
    web: { boxShadow: "0 1px 4px rgba(0,0,0,0.06)" },
    default: {
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.06,
      shadowRadius: 4,
      elevation: 2,
    },
  })!,
  md: Platform.select({
    web: { boxShadow: "0 4px 12px rgba(0,0,0,0.08)" },
    default: {
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.08,
      shadowRadius: 12,
      elevation: 4,
    },
  })!,
};
