import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import Ionicons from '@expo/vector-icons/Ionicons';

// Registers the background location task in the top-level scope.
import './src/lib/tracking';

import { AuthProvider } from './src/context/AuthContext';
import { ShiftProvider } from './src/context/ShiftContext';
import { LeaveProvider } from './src/context/LeaveContext';
import RootNavigator from './src/navigation/RootNavigator';
import { hydrateRuntimeConfig } from './src/lib/runtimeConfig';
import { BrandLoader } from './src/components/Loader';
import { useTheme } from './src/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Boot({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>{children}</View>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({ ...Ionicons.font });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await hydrateRuntimeConfig();
      if (mounted) setReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (fontsLoaded && ready) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, ready]);

  if (!fontsLoaded || !ready) {
    return (
      <Boot>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <BrandLoader label="Starting Vefixx…" />
        </View>
      </Boot>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Boot>
          <AuthProvider>
            <ShiftProvider>
              <LeaveProvider>
                <RootNavigator />
              </LeaveProvider>
            </ShiftProvider>
          </AuthProvider>
          <StatusBar style="light" />
        </Boot>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}