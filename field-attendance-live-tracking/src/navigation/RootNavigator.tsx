import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { NavigationContainer, type Theme as NavTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme';
import LoginScreen from '../screens/LoginScreen';
import HomeScreen from '../screens/HomeScreen';
import HistoryScreen from '../screens/HistoryScreen';
import ProfileScreen from '../screens/ProfileScreen';
import SelfieScreen from '../screens/SelfieScreen';
import FaceSetupScreen from '../screens/FaceSetupScreen';
import ChangePasswordScreen from '../screens/ChangePasswordScreen';
import LeaveScreen from '../screens/LeaveScreen';
import TasksScreen from '../screens/TasksScreen';
import type { RootStackParamList, MainTabParamList } from './types';
import { useShift } from '../context/ShiftContext';
import { BrandLoader } from '../components/Loader';

const RootStack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

function LoadingScreen({ label = 'Loading your workspace…' }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
      <BrandLoader label={label} />
    </View>
  );
}

function MainTabs() {
  const theme = useTheme();
  const { colors, font, radius } = theme;
  const insets = useSafeAreaInsets();
  const { shift } = useShift();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderTopWidth: 1,
          borderTopColor: colors.tabBarBorder,
          height: 70 + insets.bottom,
          paddingBottom: insets.bottom + 8,
          paddingTop: 8,
          paddingHorizontal: 8,
        },
        tabBarItemStyle: {
          borderRadius: 12,
          marginHorizontal: 2,
        },
        tabBarActiveBackgroundColor: 'rgba(67,136,255,0.09)',
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: '#6D82A0',
        tabBarLabelStyle: {
          fontSize: 9,
          lineHeight: 12,
          fontWeight: '700',
          letterSpacing: 0.4,
          textTransform: 'uppercase',
          marginTop: 3,
        },
        tabBarIcon: ({ focused, color }) => {
          const icons: Record<string, { active: keyof typeof Ionicons.glyphMap; inactive: keyof typeof Ionicons.glyphMap }> = {
            Home: { active: 'home', inactive: 'home-outline' },
            Tasks: { active: 'checkmark-done-circle', inactive: 'checkmark-done-circle-outline' },
            History: { active: 'calendar', inactive: 'calendar-outline' },
            Leave: { active: 'calendar-clear', inactive: 'calendar-clear-outline' },
            Profile: { active: 'person-circle', inactive: 'person-circle-outline' },
          };
          const iconSet = icons[route.name] ?? icons.Home;
          return (
            <View style={{ alignItems: 'center', justifyContent: 'center' }}>
              {route.name === 'Home' && shift && (
                <View
                  style={{
                    position: 'absolute',
                    top: -2,
                    right: -4,
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: colors.success,
                    borderWidth: 1.5,
                    borderColor: colors.tabBar,
                  }}
                />
              )}
              <Ionicons name={focused ? iconSet.active : iconSet.inactive} size={24} color={color} />
            </View>
          );
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: 'Shift' }} />
      <Tab.Screen name="Tasks" component={TasksScreen} options={{ tabBarLabel: 'Tasks' }} />
      <Tab.Screen name="History" component={HistoryScreen} options={{ tabBarLabel: 'History' }} />
      <Tab.Screen name="Leave" component={LeaveScreen} options={{ tabBarLabel: 'Leave' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: 'Profile' }} />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const { status, employee } = useAuth();
  const { faceEnrolled } = useShift();
  const theme = useTheme();
  const { colors } = theme;
  // Never block the app on a slow or failed face check. After a short wait the
  // app opens; the server still rejects a punch when the face is not enrolled.
  const [faceCheckTimedOut, setFaceCheckTimedOut] = useState(false);

  useEffect(() => {
    if (status !== 'authenticated' || faceEnrolled !== null) {
      setFaceCheckTimedOut(false);
      return;
    }
    const timer = setTimeout(() => setFaceCheckTimedOut(true), 6000);
    return () => clearTimeout(timer);
  }, [status, faceEnrolled]);

  const navTheme: NavTheme = {
    dark: theme.mode === 'dark',
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.danger,
    },
    fonts: {
      regular: { fontFamily: 'System', fontWeight: '400' },
      medium: { fontFamily: 'System', fontWeight: '500' },
      bold: { fontFamily: 'System', fontWeight: '700' },
      heavy: { fontFamily: 'System', fontWeight: '800' },
    },
  };

  if (status === 'loading') return <LoadingScreen />;
  if (status === 'authenticated' && faceEnrolled === null && !faceCheckTimedOut) {
    return <LoadingScreen label="Checking face verification…" />;
  }

  return (
    <NavigationContainer theme={navTheme}>
      <RootStack.Navigator screenOptions={{ headerShown: false, animation: 'fade' }}>
        {status === 'authenticated' ? (
          faceEnrolled === false ? (
            <RootStack.Screen name="FaceSetup" component={FaceSetupScreen} />
          ) : employee?.mustChangePassword ? (
            <RootStack.Screen name="ChangePassword" component={ChangePasswordScreen} />
          ) : (
            <>
              <RootStack.Screen name="Main" component={MainTabs} />
              <RootStack.Screen
                name="Selfie"
                component={SelfieScreen}
                options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }}
              />
            </>
          )
        ) : (
          <RootStack.Screen name="Login" component={LoginScreen} />
        )}
      </RootStack.Navigator>
    </NavigationContainer>
  );
}
