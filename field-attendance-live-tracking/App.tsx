import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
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

/** Catches JavaScript render errors so the app shows a message instead of the Android crash dialog. */
class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: unknown) {
    console.warn('[app] render error', error);
  }
  render() {
    if (this.state.hasError) {
      return (
        <Boot>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 10 }}>
            <Text style={{ color: '#F0F5FF', fontSize: 17, fontWeight: '700' }}>Something went wrong</Text>
            <Text style={{ color: '#8AA3C0', fontSize: 13, textAlign: 'center', lineHeight: 20 }}>
              Close and open Vefixx again. Your shift and location tracking stay saved.
            </Text>
          </View>
        </Boot>
      );
    }
    return this.props.children;
  }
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
          <AppErrorBoundary>
            <AuthProvider>
              <ShiftProvider>
                <LeaveProvider>
                  <RootNavigator />
                </LeaveProvider>
              </ShiftProvider>
            </AuthProvider>
          </AppErrorBoundary>
          <StatusBar style="light" />
        </Boot>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}