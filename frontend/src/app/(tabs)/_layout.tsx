import { Colors } from "@/constants/Colors";
import { useFridge } from "@/store/FridgeStore";
import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useColorScheme, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const TAB_BAR_CONTENT_HEIGHT = 72;
const TAB_BAR_VERTICAL_PADDING = 6;
const TAB_LABEL_LINE_HEIGHT = 16;

export default function TabLayout() {
  const colorScheme = useColorScheme() === "dark" ? "dark" : "light";
  const colors = Colors[colorScheme];
  const { user } = useFridge();
  const isAdmin = user?.role === "admin";
  const { bottom } = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const extraLabelHeight = Math.ceil(TAB_LABEL_LINE_HEIGHT * Math.max(0, fontScale - 1));

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.tabIconDefault,
        tabBarLabelStyle: {
          fontSize: 11,
          lineHeight: TAB_LABEL_LINE_HEIGHT,
        },
        tabBarStyle: {
          backgroundColor: colors.cardBackground,
          borderTopColor: colors.border,
          height: TAB_BAR_CONTENT_HEIGHT + extraLabelHeight + bottom,
          paddingBottom: TAB_BAR_VERTICAL_PADDING + bottom,
          paddingTop: TAB_BAR_VERTICAL_PADDING,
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
          tabBarLabel: "สแกน",
          tabBarAccessibilityLabel: "สแกนบาร์โค้ดหรือ QR Code",
          tabBarButton: isAdmin ? () => null : undefined, // ซ่อนแท็บสแกนสำหรับแอดมินโดยสมบูรณ์
          tabBarIcon: ({ color, focused }) => (
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: focused ? colors.tint : colors.text,
                justifyContent: "center",
                alignItems: "center",
                shadowColor: focused ? colors.tint : colors.text,
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.3,
                shadowRadius: 6,
                elevation: 4,
              }}
            >
              <Ionicons name="qr-code" size={20} color={focused ? colors.onTint : colors.background} />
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
