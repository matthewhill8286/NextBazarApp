import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { Ionicons } from "@expo/vector-icons";
import { View, ActivityIndicator } from "react-native";
import { useTheme } from "@/hooks/use-theme";
import { AuthProvider } from "@/lib/auth-context";
import { FavoritesProvider } from "@/lib/favorites-context";
import { usePushNotifications } from "@/lib/use-push-notifications";

function AppWithNotifications({ children }: { children: React.ReactNode }) {
  usePushNotifications();
  return <>{children}</>;
}

export default function RootLayout() {
  const colors = useTheme();
  // Preload the icon font so Ionicons never renders the "." placeholder on web
  const [fontsLoaded] = useFonts(Ionicons.font);

  if (!fontsLoaded) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.background,
        }}
      >
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const isDark = colors.text === "#f9fafb";

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AppWithNotifications>
          <FavoritesProvider>
            <StatusBar style={isDark ? "light" : "dark"} />
            <Stack
              screenOptions={{
                headerTintColor: colors.primary,
                headerTitleStyle: { fontWeight: "700", color: colors.text },
                headerShadowVisible: false,
                headerStyle: { backgroundColor: colors.surface },
                contentStyle: { backgroundColor: colors.background },
              }}
            >
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen
                name="listing/[slug]"
                options={{
                  headerShown: true,
                  headerTitle: "",
                  headerBackTitle: "Back",
                }}
              />
              <Stack.Screen
                name="profile/[id]"
                options={{
                  headerShown: true,
                  headerTitle: "Seller Profile",
                  headerBackTitle: "Back",
                }}
              />
              <Stack.Screen
                name="auth/login"
                options={{
                  headerShown: true,
                  headerTitle: "",
                  headerBackTitle: "Back",
                  presentation: "modal",
                }}
              />
              <Stack.Screen
                name="auth/register"
                options={{
                  headerShown: true,
                  headerTitle: "",
                  headerBackTitle: "Back",
                  presentation: "modal",
                }}
              />
              <Stack.Screen
                name="post/index"
                options={{
                  headerShown: false,
                  presentation: "modal",
                }}
              />
              <Stack.Screen
                name="my-listings/index"
                options={{
                  headerShown: false,
                }}
              />
              <Stack.Screen
                name="post/edit/[id]"
                options={{
                  headerShown: false,
                  presentation: "modal",
                }}
              />
              <Stack.Screen
                name="messages/[id]"
                options={{
                  headerShown: false,
                }}
              />
              <Stack.Screen
                name="profile/edit"
                options={{
                  headerShown: false,
                  presentation: "modal",
                }}
              />
            </Stack>
          </FavoritesProvider>
        </AppWithNotifications>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
