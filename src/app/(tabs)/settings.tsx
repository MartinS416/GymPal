import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Card, Divider } from '@/components/card';
import { Chevron } from '@/components/chevron';
import { Screen } from '@/components/screen';
import { ScreenHeader } from '@/components/screen-header';
import { SegmentedControl } from '@/components/segmented-control';
import { Text } from '@/components/text';
import { spacing } from '@/constants/theme';
import { useDatabaseState } from '@/db/database-provider';
import { injurySelectionLabel } from '@/lib/injuries';
import { activateOnSpace } from '@/lib/keyboard';
import { formatHeight, formatWeight, type MeasurementSystem } from '@/lib/units';
import { useSkin } from '@/skins/skin-context';
import { SkinPicker } from '@/skins/skin-picker';
import { SkinRoll } from '@/skins/skin-roll';
import { SkinStore } from '@/skins/skin-store';
import { ALL_SKINS_UNLOCKED } from '@/skins/skins';
import { SupportCard } from '@/support/support-card';
import { useProfile } from '@/state/profile-context';

const UNIT_OPTIONS = [
  { value: 'metric', label: 'Metric · kg, cm' },
  { value: 'imperial', label: 'Imperial · lb, ft' },
] as const;

export default function SettingsScreen() {
  const { profile, updateProfile } = useProfile();
  const { deleteAllData } = useDatabaseState();
  const { hydrated, allSkinsUnlocked, resetSkins } = useSkin();
  const router = useRouter();
  const [savingUnits, setSavingUnits] = useState(false);
  const [savingInjuryMessages, setSavingInjuryMessages] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [injuryError, setInjuryError] = useState<string | null>(null);
  const version = Constants.expoConfig?.version ?? '1.0.0';

  const changeUnits = useCallback(async (system: MeasurementSystem) => {
    if (!profile || system === profile.system || savingUnits) return;
    setSavingUnits(true);
    setError(null);
    try {
      // Measurements are stored canonically, so changing units only changes
      // how values are shown and entered throughout the app.
      await updateProfile({ system });
    } catch {
      setError('Could not save your unit preference. Please try again.');
    } finally {
      setSavingUnits(false);
    }
  }, [profile, updateProfile, savingUnits]);

  const changeInjuryMessages = useCallback(async (injuryWarnings: boolean) => {
    if (!profile || profile.injuryWarnings === injuryWarnings || savingInjuryMessages) return;
    setSavingInjuryMessages(true);
    setInjuryError(null);
    try {
      // Turning the messages off keeps the selected areas on the profile, so
      // switching them back on restores every warning.
      await updateProfile({ injuryWarnings });
    } catch {
      setInjuryError('Could not save your injury message setting. Please try again.');
    } finally {
      setSavingInjuryMessages(false);
    }
  }, [profile, updateProfile, savingInjuryMessages]);

  const confirmDelete = useCallback(() => {
    if (deleting) {
      return;
    }
    Alert.alert(
      'Delete all local data?',
      'This permanently removes your profile, plans and workout history from this device. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete everything',
          style: 'destructive',
          onPress: () => {
            setDeleting(true);
            void deleteAllData()
              .then(() => {
                resetSkins();
                router.replace('/onboarding');
              })
              .catch(() => Alert.alert('Could not delete data', 'Your data may not be fully removed. Please try again.'))
              .finally(() => setDeleting(false));
          },
        },
      ]
    );
  }, [deleteAllData, deleting, resetSkins, router]);

  return (
    <Screen bottomInset={0}>
      <ScreenHeader title="Settings" subtitle="Make GymPal work the way you do." />

      <View style={styles.section}>
        <Text variant="eyebrow">PROFILE</Text>
        <Card flush>
          <SettingsRow
            title="Your details"
            subtitle={
              profile
                ? `${profile.name} · ${formatHeight(profile.heightCm, profile.system)} · ${formatWeight(profile.weightKg, profile.system)}`
                : 'Name, height and weight'
            }
            onPress={() => router.push('/profile')}
            testID="settings-profile"
          />
        </Card>
      </View>

      <View style={styles.section}>
        <Text variant="eyebrow">PREFERENCES</Text>
        <Card>
          <Text variant="subheading">Measurement units</Text>
          <Text variant="caption" tone="textSecondary" style={styles.description}>
            Used for weights, body measurements and exercise targets.
          </Text>
          <View style={styles.control}>
            <SegmentedControl
              options={[...UNIT_OPTIONS]}
              value={profile?.system ?? 'metric'}
              onChange={(value) => void changeUnits(value)}
              label="Measurement units"
              testID="settings-units"
            />
          </View>
          {savingUnits ? <Text variant="caption" tone="textSecondary">Saving…</Text> : null}
          {error ? <Text variant="caption" tone="danger" accessibilityRole="alert">{error}</Text> : null}
        </Card>
      </View>

      <View style={styles.section}>
        <Text variant="eyebrow">TRAINING</Text>
        <Card flush>
          <SettingsRow
            title="Injury areas"
            subtitle={
              profile && profile.injuries.length === 0
                ? 'None selected — no exercise warnings yet'
                : injurySelectionLabel(profile?.injuries ?? [])
            }
            onPress={() => router.push('/injuries')}
            testID="settings-injury-areas"
          />
          <Divider style={styles.rowDivider} />
          <SettingsToggleRow
            title="Injury messages"
            subtitle={
              profile && profile.injuries.length === 0
                ? 'No injury areas selected yet, so there are no exercise warnings to show.'
                : 'Show a warning when an exercise may strain a selected area. Turning this off keeps your selections.'
            }
            value={profile?.injuryWarnings ?? true}
            onToggle={(enabled) => void changeInjuryMessages(enabled)}
            disabled={savingInjuryMessages}
            testID="settings-injury-messages"
          />
        </Card>
        {savingInjuryMessages ? (
          <Text variant="caption" tone="textSecondary">Saving…</Text>
        ) : null}
        {injuryError ? (
          <Text variant="caption" tone="danger" accessibilityRole="alert">
            {injuryError}
          </Text>
        ) : null}
      </View>

      <View style={styles.section}>
        <Text variant="eyebrow">APPEARANCE</Text>
        <Card>
          <Text variant="subheading">Skin</Text>
          <Text variant="caption" tone="textSecondary" style={styles.description}>
            A palette for every surface — session, charts and calendar included.
          </Text>
          {hydrated ? <SkinPicker /> : null}
          {hydrated && !allSkinsUnlocked ? <SkinStore /> : null}
          {allSkinsUnlocked ? (
            <Text variant="caption" tone="textTertiary" style={styles.skinsNote}>
              {ALL_SKINS_UNLOCKED
                ? 'Test build · every skin is unlocked.'
                : 'All skins are unlocked.'}
            </Text>
          ) : null}
          <SkinRoll />
        </Card>
      </View>

      <View style={styles.section}>
        <Text variant="eyebrow">YOUR DATA</Text>
        <Card flush>
          <SettingsRow
            title="Privacy & local data"
            subtitle="Learn how your information is stored"
            onPress={() => router.push('/privacy')}
            testID="settings-privacy"
          />
          <Divider style={styles.rowDivider} />
          <SettingsRow
            title="Delete all local data"
            subtitle="Permanently remove your profile, plans and workout history"
            destructive
            onPress={confirmDelete}
            disabled={deleting}
            testID="settings-delete-data"
          />
        </Card>
      </View>

      <View style={styles.section}>
        <Text variant="eyebrow">SUPPORT</Text>
        <SupportCard />
      </View>

      <View style={styles.section}>
        <Text variant="eyebrow">ABOUT</Text>
        <Card>
          <View style={styles.aboutHeader}>
            <Text variant="heading">GymPal</Text>
            <Text variant="caption" tone="textSecondary">Version {version}</Text>
          </View>
          <Text variant="caption" tone="textSecondary" style={styles.aboutCopy}>
            A free, offline-first workout tracker. No account, subscription or internet connection is required. Your training data stays on this device.
          </Text>
          <Text variant="caption" tone="textTertiary" style={styles.maker}>
            A SkachCorp product
          </Text>
        </Card>
      </View>
    </Screen>
  );
}

function SettingsRow({
  title,
  subtitle,
  destructive = false,
  disabled = false,
  onPress,
  testID,
}: {
  title: string;
  subtitle: string;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { skin } = useSkin();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        pressed ? { backgroundColor: skin.surfaceMuted } : null,
      ]}>
      <View style={styles.rowText}>
        <Text variant="bodyStrong" tone={destructive ? 'danger' : 'text'}>{title}</Text>
        <Text variant="caption" tone="textSecondary">{subtitle}</Text>
      </View>
      <Chevron />
    </Pressable>
  );
}

const SWITCH_PADDING = 3;
const SWITCH_TRACK_WIDTH = 48;
const SWITCH_TRACK_HEIGHT = 28;
const SWITCH_THUMB_SIZE = SWITCH_TRACK_HEIGHT - SWITCH_PADDING * 2;
const SWITCH_TRAVEL = SWITCH_TRACK_WIDTH - SWITCH_PADDING * 2 - SWITCH_THUMB_SIZE;

function SettingsToggleRow({
  title,
  subtitle,
  value,
  disabled = false,
  onToggle,
  testID,
}: {
  title: string;
  subtitle: string;
  value: boolean;
  disabled?: boolean;
  onToggle: (value: boolean) => void;
  testID: string;
}) {
  const { skin } = useSkin();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={`${title}. ${subtitle}`}
      accessibilityState={{ checked: value, disabled }}
      aria-checked={value}
      aria-disabled={disabled}
      disabled={disabled}
      onKeyDown={(event) => activateOnSpace(event, () => onToggle(!value))}
      onPress={() => onToggle(!value)}
      style={({ pressed }) => [
        styles.row,
        pressed && !disabled ? { backgroundColor: skin.surfaceMuted } : null,
        disabled ? styles.rowDisabled : null,
      ]}
      testID={testID}>
      <View style={styles.rowText}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="caption" tone="textSecondary">{subtitle}</Text>
      </View>
      <View
        style={[
          styles.switchTrack,
          { backgroundColor: value ? skin.accent : skin.border },
        ]}>
        <View
          style={[
            styles.switchThumb,
            {
              backgroundColor: value ? skin.onAccent : skin.surface,
              transform: [{ translateX: value ? SWITCH_TRAVEL : 0 }],
            },
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
  description: {
    marginTop: spacing.xs,
  },
  control: {
    marginTop: spacing.base,
  },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.base,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  rowText: {
    flex: 1,
    gap: spacing.xxs,
  },
  rowDivider: {
    marginLeft: spacing.lg,
  },
  rowDisabled: {
    opacity: 0.6,
  },
  switchTrack: {
    width: SWITCH_TRACK_WIDTH,
    height: SWITCH_TRACK_HEIGHT,
    borderRadius: SWITCH_TRACK_HEIGHT / 2,
    padding: SWITCH_PADDING,
  },
  switchThumb: {
    width: SWITCH_THUMB_SIZE,
    height: SWITCH_THUMB_SIZE,
    borderRadius: SWITCH_THUMB_SIZE / 2,
  },
  skinsNote: {
    marginTop: spacing.md,
  },
  aboutHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  aboutCopy: {
    marginTop: spacing.sm,
  },
  maker: {
    marginTop: spacing.md,
  },
});
