import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import { FridgeProvider } from '@/store/FridgeStore';

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <FridgeProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <Stack>
          {/* Main Tab interface */}
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          
          {/* Sub-screens */}
          <Stack.Screen name="item/[id]" options={{ title: 'รายละเอียดวัตถุดิบ' }} />
          <Stack.Screen name="item/add" options={{ presentation: 'modal', title: 'เพิ่มวัตถุดิบด้วยตัวเอง' }} />
          
          {/* Fallback screen */}
          <Stack.Screen name="+not-found" options={{ title: 'ไม่พบหน้านี้' }} />
        </Stack>
        <StatusBar style="auto" />
      </ThemeProvider>
    </FridgeProvider>
  );
}
