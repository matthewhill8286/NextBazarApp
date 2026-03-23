/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import {
  light,
  dark,
  spacing,
  radius,
  typography,
  shadow,
} from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";

export function useTheme() {
  const scheme = useColorScheme();
  const colors = scheme === "dark" ? dark : light;

  return {
    ...colors,
    spacing,
    radius,
    typography,
    shadow,
  };
}
