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
import { useShift } from '../context/ShiftContext';
import { useAuth } from '../context/AuthContext';
import { presentError } from '../lib/errorHints';
import type { SelfiePhoto } from '../types';
import { useTheme } from '../theme';
import Button from '../components/Button';
import AppDialog from '../components/AppDialog';
import { Spinner } from '../components/Loader';

/**
 * Mandatory first-time face setup. The employee captures one live selfie that
 * becomes the reference face for every future punch-in / punch-out.
 */
export default function FaceSetupScreen() {
  const theme = useTheme();
  const { colors, radius, font } = theme;
  const insets = useSafeAreaInsets();
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const guideWidth = Math.min(220, winWidth * 0.62);
  const guideHeight = Math.min(280, winHeight * 0.38);
  const { enrollFace } = useShift();
  const { logout } = useAuth();

  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [photo, setPhoto] = useState<SelfiePhoto | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<{ title: string; hint: string; backendText?: string; code?: string } | null>(null);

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
    if (!photo || submitting) return;
    setSubmitting(true);
    setFailure(null);
    try {
      await enrollFace(photo);
      // On success the navigator switches to the main app automatically.
    } catch (e: any) {
      const ep = presentError(e);
      setFailure({ title: ep.title, hint: ep.hint ?? ep.title, backendText: ep.backendText ?? undefined, code: ep.code ?? undefined });
    } finally {
      setSubmitting(false);
    }
  };

  if (!permission) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <Spinner size={30} color={colors.primary} strokeWidth={3} />
      </View>
    );
  }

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
          Vefixx needs one live selfie to register your face. Every punch-in and punch-out selfie must match this face.
        </Text>
        {permission.canAskAgain ? (
          <Button label="Allow Camera Access" variant="primary" size="lg" icon="camera-outline" fullWidth onPress={requestPermission} />
        ) : (
          <Button label="Open App Settings" variant="secondary" size="lg" icon="settings-outline" fullWidth onPress={() => Linking.openSettings()} />
        )}
        <View style={{ marginTop: 12, width: '100%' }}>
          <Button label="Sign out" variant="ghost" size="md" icon="log-out-outline" fullWidth onPress={() => logout()} />
        </View>
      </View>
    );
  }

  if (photo) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <Image source={{ uri: photo.uri }} style={{ flex: 1 }} contentFit="cover" />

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
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="close" size={20} color="#fff" />
          </Pressable>
          <Text style={{ flex: 1, fontSize: font.base, fontWeight: '700', color: '#fff' }}>
            Face Setup Preview
          </Text>
        </View>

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
          <Text style={{ fontSize: font.sm, color: 'rgba(255,255,255,0.75)', textAlign: 'center', marginBottom: 4 }}>
            Check that your face is clear. This photo will be your verified face for all punches.
          </Text>
          <Pressable
            onPress={submit}
            disabled={submitting}
            style={({ pressed }) => ({
              height: 58,
              borderRadius: radius.xl,
              backgroundColor: pressed ? '#0A6E3A' : colors.success,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              opacity: submitting ? 0.75 : 1,
            })}
          >
            {submitting ? (
              <Spinner size={22} color="#fff" />
            ) : (
              <>
                <Ionicons name="scan-outline" size={22} color="#fff" />
                <Text style={{ fontSize: font.lg, fontWeight: '700', color: '#fff' }}>Verify My Face</Text>
              </>
            )}
          </Pressable>

          <Pressable
            onPress={() => setPhoto(null)}
            disabled={submitting}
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
            })}
          >
            <Ionicons name="refresh-outline" size={18} color="#fff" />
            <Text style={{ fontSize: font.base, fontWeight: '600', color: '#fff' }}>Retake Photo</Text>
          </Pressable>
        </View>

        <AppDialog
          visible={!!failure}
          tone="danger"
          icon="alert-circle"
          title={failure?.title ?? 'Face setup failed'}
          description={failure?.hint}
          backendText={failure?.backendText}
          code={failure?.code}
          onRequestClose={() => setFailure(null)}
          actions={[
            { label: 'Retake', variant: 'primary', onPress: () => { setFailure(null); setPhoto(null); }, loading: submitting },
            { label: 'Cancel', variant: 'secondary', onPress: () => setFailure(null) },
          ]}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView ref={cameraRef} style={{ flex: 1 }} facing="front" mirror />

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
        <Text style={{ flex: 1, fontSize: font.base, fontWeight: '700', color: '#fff' }}>
          Face Verification Setup
        </Text>
        <Pressable
          onPress={() => logout()}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.15)' }}
        >
          <Ionicons name="log-out-outline" size={14} color="#fff" />
          <Text style={{ fontSize: font.xs, fontWeight: '700', color: '#fff' }}>Sign out</Text>
        </Pressable>
      </View>

      <View
        style={{
          position: 'absolute',
          top: '18%',
          alignSelf: 'center',
          width: guideWidth,
          height: guideHeight,
          borderRadius: guideWidth / 2,
          borderWidth: 2,
          borderColor: 'rgba(255,255,255,0.45)',
          borderStyle: 'dashed',
        }}
      />

      <View
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 24,
          paddingTop: 20,
          backgroundColor: 'rgba(0,0,0,0.65)',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <Text style={{ fontSize: font.sm, color: 'rgba(255,255,255,0.85)', textAlign: 'center', fontWeight: '600' }}>
          Set up your face to use the app
        </Text>
        <Text style={{ fontSize: font.xs, color: 'rgba(255,255,255,0.6)', textAlign: 'center' }}>
          Look straight at the camera in good light. Remove sunglasses, caps or masks. Only the registered employee can punch.
        </Text>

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
            borderColor: colors.primary,
            opacity: capturing ? 0.6 : 1,
          })}
        >
          {capturing ? (
            <Spinner size={24} color={colors.primary} />
          ) : (
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary }} />
          )}
        </Pressable>
      </View>

      <AppDialog
        visible={!!failure}
        tone="danger"
        icon="alert-circle"
        title={failure?.title ?? 'Camera error'}
        description={failure?.hint}
        backendText={failure?.backendText}
        code={failure?.code}
        onRequestClose={() => setFailure(null)}
        actions={[{ label: 'OK', variant: 'primary', onPress: () => setFailure(null) }]}
      />
    </View>
  );
}
