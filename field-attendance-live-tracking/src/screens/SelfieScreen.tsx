import React, { useRef, useState } from 'react';
import {
  Linking,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useShift } from '../context/ShiftContext';
import { presentError } from '../lib/errorHints';
import type { SelfiePhoto } from '../types';
import type { RootStackParamList } from '../navigation/types';
import { useTheme } from '../theme';
import Button from '../components/Button';
import AppDialog from '../components/AppDialog';
import { Spinner } from '../components/Loader';

type Props = NativeStackScreenProps<RootStackParamList, 'Selfie'>;

export default function SelfieScreen({ route, navigation }: Props) {
  const { mode } = route.params;
  const theme = useTheme();
  const { colors, radius, font } = theme;
  const insets = useSafeAreaInsets();
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const guideWidth = Math.min(220, winWidth * 0.62);
  const guideHeight = Math.min(280, winHeight * 0.38);
  const { geo, submitPunch } = useShift();

  const cameraRef = useRef<CameraView>(null);
  // Synchronous locks: stop a second tap before React state updates.
  const submitLockRef = useRef(false);
  const doneRef = useRef(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraAvailable, setCameraAvailable] = useState<boolean | null>(null);
  const [photo, setPhoto] = useState<SelfiePhoto | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<{ title: string; hint: string; backendText?: string; code?: string } | null>(null);
  const [success, setSuccess] = useState(false);

  const isIn = mode === 'in';
  const themeColor = isIn ? colors.success : colors.danger;

  const gpsZoneColor = geo.mocked
    ? colors.warning
    : geo.hasFix && geo.accuracyOk
    ? geo.inside ? colors.success : colors.danger
    : colors.textFaint;

  const gpsZoneLabel = geo.mocked
    ? 'Mock GPS'
    : !geo.hasFix ? 'No GPS'
    : !geo.accuracyOk ? 'Weak Signal'
    : geo.inside ? 'In Zone' : 'Out of Zone';

  const takePicture = async () => {
    if (capturing || !cameraRef.current) return;
    setCapturing(true);
    try {
      const result = await cameraRef.current.takePictureAsync({ quality: 0.5, exif: false });
      if (result) {
        setPhoto({ uri: result.uri, width: result.width, height: result.height, capturedAt: Date.now() });
      }
    } catch (e: any) {
      setFailure({ title: 'Camera error', hint: e?.message ?? 'Could not take photo' });
    } finally {
      setCapturing(false);
    }
  };

  const submit = async () => {
    if (!photo || submitting || submitLockRef.current || doneRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    setFailure(null);
    try {
      await submitPunch(mode, photo);
      doneRef.current = true;
      setSuccess(true);
    } catch (e: any) {
      const ep = presentError(e);
      setFailure({ title: ep.title, hint: ep.hint ?? ep.title, backendText: ep.backendText ?? undefined, code: ep.code ?? undefined });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSuccessClose = () => {
    setSuccess(false);
    navigation.goBack();
  };

  // Loading permission
  if (!permission) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <Spinner size={30} color={colors.primary} strokeWidth={3} />
      </View>
    );
  }

  // Permission gate
  if (!permission.granted) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }}>
        <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 24, borderWidth: 2, borderColor: colors.primary + '30' }}>
          <Ionicons name="camera-outline" size={36} color={colors.primary} />
        </View>
        <Text style={{ fontSize: font.xxl, fontWeight: '800', color: colors.text, marginBottom: 10, textAlign: 'center' }}>
          Camera Access Required
        </Text>
        <Text style={{ fontSize: font.base, color: colors.textMuted, textAlign: 'center', lineHeight: 22, marginBottom: 28 }}>
          A live selfie is required to verify your identity before clocking {mode}.
        </Text>
        {permission.canAskAgain ? (
          <Button label="Allow Camera Access" variant="primary" size="lg" icon="camera-outline" fullWidth onPress={requestPermission} />
        ) : (
          <Button label="Open App Settings" variant="secondary" size="lg" icon="settings-outline" fullWidth onPress={() => Linking.openSettings()} />
        )}
        <View style={{ marginTop: 12, width: '100%' }}>
          <Button label="Cancel" variant="ghost" size="md" icon="close" fullWidth onPress={() => navigation.goBack()} />
        </View>
      </View>
    );
  }

  // Photo preview
  if (photo) {
    const locked = submitting || success;
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <Image
          source={{ uri: photo.uri }}
          style={{ flex: 1 }}
          contentFit="cover"
        />

        {/* Top bar */}
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            paddingTop: insets.top + 10,
            paddingHorizontal: 20,
            paddingBottom: 16,
            backgroundColor: 'rgba(0,0,0,0.6)',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <Pressable
            onPress={() => setPhoto(null)}
            disabled={locked}
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center', opacity: locked ? 0.4 : 1 }}
          >
            <Ionicons name="close" size={20} color="#fff" />
          </Pressable>
          <Text style={{ flex: 1, fontSize: font.base, fontWeight: '700', color: '#fff' }}>
            {isIn ? 'Clock In' : 'Clock Out'} Preview
          </Text>
          {/* GPS zone badge */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: gpsZoneColor + '25', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: gpsZoneColor + '50' }}>
            <Ionicons name="locate" size={12} color={gpsZoneColor} />
            <Text style={{ fontSize: font.xs, fontWeight: '700', color: gpsZoneColor }}>{gpsZoneLabel}</Text>
          </View>
        </View>

        {/* Bottom actions */}
        <View
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            paddingBottom: insets.bottom + 20,
            paddingHorizontal: 20,
            paddingTop: 20,
            backgroundColor: 'rgba(0,0,0,0.75)',
            gap: 10,
          }}
        >
          <Pressable
            onPress={submit}
            disabled={locked}
            style={({ pressed }) => ({
              height: 58,
              borderRadius: radius.xl,
              backgroundColor: pressed ? (isIn ? '#0A6E3A' : '#B02020') : themeColor,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              opacity: locked ? 0.6 : 1,
            })}
          >
            {submitting ? (
              <>
                <Spinner size={22} color="#fff" />
                <Text style={{ fontSize: font.lg, fontWeight: '700', color: '#fff' }}>
                  Please wait…
                </Text>
              </>
            ) : (
              <>
                <Ionicons name={isIn ? 'log-in' : 'log-out'} size={22} color="#fff" />
                <Text style={{ fontSize: font.lg, fontWeight: '700', color: '#fff' }}>
                  Submit {isIn ? 'Clock In' : 'Clock Out'}
                </Text>
              </>
            )}
          </Pressable>

          <Pressable
            onPress={() => setPhoto(null)}
            disabled={locked}
            style={({ pressed }) => ({
              height: 46,
              borderRadius: radius.xl,
              backgroundColor: pressed ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.1)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.2)',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              opacity: locked ? 0.4 : 1,
            })}
          >
            <Ionicons name="refresh-outline" size={18} color="#fff" />
            <Text style={{ fontSize: font.base, fontWeight: '600', color: '#fff' }}>Retake Photo</Text>
          </Pressable>
        </View>

        {/* Failure dialog */}
        <AppDialog
          inline
          visible={!!failure && !success}
          tone="danger"
          icon="alert-circle"
          title={failure?.title ?? 'Punch failed'}
          description={failure?.hint}
          backendText={failure?.backendText}
          code={failure?.code}
          onRequestClose={() => setFailure(null)}
          actions={[
            { label: 'Retry', variant: 'primary', onPress: submit, loading: submitting },
            { label: 'Cancel', variant: 'secondary', onPress: () => { setFailure(null); navigation.goBack(); } },
          ]}
        />

        {/* Success dialog: shown on top of the photo preview so the user sees the result */}
        <AppDialog
          inline
          visible={success}
          tone="success"
          icon="checkmark-circle"
          title={isIn ? 'Clocked In!' : 'Clocked Out!'}
          description={
            isIn
              ? 'Your shift has started. Location tracking is now active.'
              : 'Your shift has ended. Great work today!'
          }
          onRequestClose={handleSuccessClose}
          actions={[
            { label: 'Continue', variant: 'success', onPress: handleSuccessClose },
          ]}
        />
      </View>
    );
  }

  // Camera viewfinder
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        ref={cameraRef}
        style={{ flex: 1 }}
        facing="front"
        mirror
      />

      {/* Top bar */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          paddingTop: insets.top + 10,
          paddingHorizontal: 20,
          paddingBottom: 16,
          backgroundColor: 'rgba(0,0,0,0.5)',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <Pressable
          onPress={() => navigation.goBack()}
          style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="close" size={20} color="#fff" />
        </Pressable>
        <Text style={{ flex: 1, fontSize: font.base, fontWeight: '700', color: '#fff' }}>
          {isIn ? 'Clock In Selfie' : 'Clock Out Selfie'}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: gpsZoneColor + '25', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: gpsZoneColor + '50' }}>
          <Ionicons name="locate" size={12} color={gpsZoneColor} />
          <Text style={{ fontSize: font.xs, fontWeight: '700', color: gpsZoneColor }}>{gpsZoneLabel}</Text>
        </View>
      </View>

      {/* Face guide circle */}
      <View
        style={{
          position: 'absolute',
          top: '18%',
          alignSelf: 'center',
          width: guideWidth,
          height: guideHeight,
          borderRadius: guideWidth / 2,
          borderWidth: 2,
          borderColor: 'rgba(255,255,255,0.4)',
          borderStyle: 'dashed',
        }}
      />

      {/* Bottom shutter */}
      <View
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 24,
          paddingTop: 20,
          backgroundColor: 'rgba(0,0,0,0.6)',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <Text style={{ fontSize: font.sm, color: 'rgba(255,255,255,0.65)', textAlign: 'center' }}>
          Look straight at the camera. Your selfie must match your verified face.
        </Text>

        {/* Shutter button */}
        <Pressable
          onPress={takePicture}
          disabled={capturing}
          style={({ pressed }) => ({
            width: 76,
            height: 76,
            borderRadius: 38,
            backgroundColor: pressed ? 'rgba(255,255,255,0.8)' : '#fff',
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 4,
            borderColor: themeColor,
            opacity: capturing ? 0.6 : 1,
          })}
        >
          {capturing ? (
            <Spinner size={24} color={themeColor} />
          ) : (
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: themeColor,
              }}
            />
          )}
        </Pressable>

      </View>
    </View>
  );
}
