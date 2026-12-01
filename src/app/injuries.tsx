import { useCallback, useEffect, useRef, useState } from 'react';
import { Redirect, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { InjuryPicker } from '@/components/injury-picker';
import { LoadingScreen } from '@/components/loading-screen';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { spacing } from '@/constants/theme';
import { normalizeInjuries, type InjuryArea } from '@/lib/injuries';
import type { Profile } from '@/lib/profile';
import { useSkin } from '@/skins/skin-context';
import { useProfile } from '@/state/profile-context';

/**
 * Edit the injury areas after onboarding.
 *
 * The picker works on a draft: leaving without saving keeps the stored areas.
 * Saving writes the whole selection in one update, and never touches the
 * injury messages preference, so the switch in Settings keeps working on its
 * own.
 */
export default function InjuryAreasScreen() {
  const { status, profile } = useProfile();

  if (status === 'loading') {
    return <LoadingScreen label="Loading your profile" />;
  }

  if (!profile) {
    return <Redirect href="/onboarding" />;
  }

  return <InjuryAreasEditor profile={profile} />;
}

function InjuryAreasEditor({ profile }: { profile: Profile }) {
  const router = useRouter();
  const { skin } = useSkin();
  const { updateProfile } = useProfile();
  // Seeding from the loaded profile means the picker opens on the saved
  // selection. Later writes to the profile cannot overwrite edits in progress.
  const [draft, setDraft] = useState<InjuryArea[]>(() => [...profile.injuries]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const close = useCallback(() => {
    // A deep link into this screen has nothing to go back to.
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings');
    }
  }, [router]);

  const save = useCallback(async () => {
    if (saving) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateProfile({ injuries: normalizeInjuries(draft) });
      // The user may have left the screen while the write was finishing; only
      // close it if it is still the one showing.
      if (mounted.current) {
        close();
      }
    } catch {
      if (!mounted.current) {
        return;
      }
      setError('Could not save your injury areas. Please try again.');
      setSaving(false);
    }
  }, [close, draft, saving, updateProfile]);

  return (
    <Screen
      footer={
        <View style={styles.footer} testID="injury-footer">
          {error ? (
            <Text variant="caption" tone="danger" accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <Button
            label="Save"
            onPress={() => void save()}
            loading={saving}
            testID="injury-save"
          />
        </View>
      }>
      <BackLink onPress={close} disabled={saving} testID="injury-back" />

      <View style={styles.content}>
        <Text variant="eyebrow">TRAINING</Text>
        <Text variant="title" style={styles.title}>
          Injury areas
        </Text>
        <Text variant="body" tone="textSecondary" style={styles.lead}>
          Select any areas you have injured. GymPal will flag exercises that may
          put extra strain on them.
        </Text>
      </View>

      <View style={styles.picker}>
        <InjuryPicker selected={draft} onChange={setDraft} />
      </View>

      {!profile.injuryWarnings ? (
        <View style={[styles.note, { borderColor: skin.border }]}>
          <Text variant="caption" tone="textSecondary">
            Injury messages are off in Settings. Your saved areas are kept, and
            warnings return when you turn messages back on.
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    marginTop: spacing.xxxl,
    gap: spacing.sm,
  },
  title: {
    marginTop: spacing.xxs,
  },
  lead: {
    marginTop: spacing.xs,
  },
  picker: {
    marginTop: spacing.xxl,
  },
  note: {
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footer: {
    gap: spacing.sm,
  },
});
