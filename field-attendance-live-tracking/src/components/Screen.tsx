import React from 'react';
import { View, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { CONTENT_MAX_WIDTH, useTheme } from '../theme';

interface ScreenProps {
  children: React.ReactNode;
  edges?: Edge[];
  style?: ViewStyle;
  noPad?: boolean;
}

export default function Screen({
  children,
  edges = ['left', 'right'],
  style,
  noPad = false,
}: ScreenProps) {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      edges={edges}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <View
        style={[
          {
            flex: 1,
            maxWidth: CONTENT_MAX_WIDTH,
            alignSelf: 'center',
            width: '100%',
            paddingHorizontal: noPad ? 0 : 16,
          },
          style,
        ]}
      >
        {children}
      </View>
    </SafeAreaView>
  );
}

export function CenteredColumn({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        {
          flex: 1,
          backgroundColor: colors.background,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <View style={{ width: '100%', maxWidth: CONTENT_MAX_WIDTH, paddingHorizontal: 16 }}>
        {children}
      </View>
    </View>
  );
}
