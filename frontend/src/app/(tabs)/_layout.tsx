import { Colors } from "@/constants/Colors";
import { useFridge } from "@/store/FridgeStore";
import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { Platform, useColorScheme, View } from "react-native";

export default function TabLayout() {
  const colorScheme = useColorScheme() === "dark" ? "dark" : "light";
  const colors = Colors[colorScheme];
  const { user } = useFridge();
  const isAdmin = user?.role === "admin";

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.tint,
        tabBarInactiveTintColor: colors.tabIconDefault,
        tabBarStyle: {
          backgroundColor: colors.cardBackground,
          borderTopColor: colors.border,
          height: Platform.OS === "ios" ? 88 : 68,
          paddingBottom: Platform.OS === "ios" ? 28 : 12,
          paddingTop: 10,
          borderTopWidth: 1.5,
          elevation: 8,
          shadowColor: "#2F3E46",
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.04,
          shadowRadius: 10,
        },
        headerStyle: {
          backgroundColor: colors.background,
          borderBottomWidth: 0,
          elevation: 0,
          shadowOpacity: 0,
        },
        headerTintColor: colors.text,
        headerTitleStyle: {
          fontWeight: "900",
          fontSize: 22,
          letterSpacing: -0.5,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: isAdmin ? "แผงควบคุมระบบ" : "วัตถุดิบทั้งหมด",
          tabBarLabel: isAdmin ? "แดชบอร์ด" : "ของในตู้เย็น",
          headerShown: false, // We will build a custom header on the dashboard
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={
                focused
                  ? isAdmin
                    ? "stats-chart"
                    : "basket"
                  : isAdmin
                    ? "stats-chart-outline"
                    : "basket-outline"
              }
              size={24}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: "สแกน QR Code / บาร์โค้ด",
          tabBarLabel: "",
          tabBarButton: isAdmin ? () => null : undefined, // ซ่อนแท็บสแกนสำหรับแอดมินโดยสมบูรณ์
          tabBarIcon: ({ color, focused }) => (
            <View
              style={{
                width: 54,
                height: 54,
                borderRadius: 27,
                backgroundColor: focused ? colors.tint : colors.text,
                justifyContent: "center",
                alignItems: "center",
                marginTop: -15, // Floating center action button style
                shadowColor: focused ? colors.tint : colors.text,
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.3,
                shadowRadius: 6,
                elevation: 4,
              }}
            >
              <Ionicons name="qr-code" size={24} color="#FFF" />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="recipes"
        options={{
          title: "เมนูอาหาร",
          tabBarLabel: "สูตรอาหาร",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "restaurant" : "restaurant-outline"}
              size={24}
              color={color}
            />
          ),
        }}
      />
    </Tabs>
  );
}
