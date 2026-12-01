import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack, type ErrorBoundaryProps } from 'expo-router';

import { LoadingScreen } from '@/components/loading-screen';
import { DatabaseProvider } from '@/db/database-provider';
import { SkinProvider, useSkin } from '@/skins/skin-context';
import { ProfileProvider } from '@/state/profile-context';

/** A last-resort boundary so a render error never leaves a blank screen. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={styles.errorScreen}>
      <Text style={styles.errorTitle}>Something went wrong</Text>
      <Text style={styles.errorMessage}>{error.message}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Try again"
        onPress={() => void retry()}
        style={styles.errorButton}
        testID="app-error-retry">
        <Text style={styles.errorButtonLabel}>Try again</Text>
      </Pressable>
    </View>
  );
}

/**
 * Root layout.
 *
 * Shows the GymPal launch loading screen with the barbell and loaded plates
 * before transitioning to the unlocked, encrypted database and app views.
 */
export default function RootLayout() {
  return (
    <SkinProvider>
      <LaunchGate />
    </SkinProvider>
  );
}

function LaunchGate() {
  const [launching, setLaunching] = useState(process.env.NODE_ENV !== 'test');

  useEffect(() => {
    if (process.env.NODE_ENV === 'test') {
      return;
    }
    const timer = setTimeout(() => {
      setLaunching(false);
    }, 3000);
    return () => clearTimeout(timer);
  }, []);

  // The provider sits above the launch screen so a saved skin is already
  // applied while the barbell loads, rather than flashing the default first.
  if (launching) {
    return <LoadingScreen label="Starting GymPal…" />;
  }

  return (
    <DatabaseProvider>
      <ProfileProvider>
        <RootStack />
      </ProfileProvider>
    </DatabaseProvider>
  );
}

const styles = StyleSheet.create({
  errorScreen: {
    flex: 1,
    justifyContent: 'center',
    gap: 12,
    padding: 24,
    backgroundColor: '#FFFFFF',
  },
  errorTitle: {
    color: '#111111',
    fontSize: 24,
    fontWeight: '700',
  },
  errorMessage: {
    color: '#5F5F64',
    fontSize: 16,
  },
  errorButton: {
    alignSelf: 'flex-start',
    marginTop: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#111111',
  },
  errorButtonLabel: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});

function RootStack() {
  const { skin } = useSkin();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: skin.background },
        animation: 'fade',
      }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="start" />
      <Stack.Screen name="plans" />
      <Stack.Screen name="plans/[planId]" />
      <Stack.Screen name="workouts/index" />
      <Stack.Screen name="workouts/[workoutId]" />
      <Stack.Screen name="progress/[metricKey]" />
      {/*
        The session owns horizontal swipes: they move between rest and
        activity. The platform back gesture would steal them, so it is off.
      */}
      <Stack.Screen
        name="session/[sessionId]"
        options={{ gestureEnabled: false, fullScreenGestureEnabled: false }}
      />
      <Stack.Screen name="sessions/[sessionId]" />
      <Stack.Screen name="privacy" />
      <Stack.Screen name="injuries" />
      <Stack.Screen name="profile" />
    </Stack>
  );
}
