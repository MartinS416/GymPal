import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance } from 'react-native';
import { Redirect, useRouter, useScrollToTop } from 'expo-router';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { MonthlyActivity } from '@/components/widgets/monthly-activity';
import { WorkoutCount } from '@/components/widgets/workout-count';
import { WorkoutFeedCard } from '@/components/workout-feed-card';
import { OptionsMenu } from '@/components/options-menu';
import { Screen } from '@/components/screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { Text } from '@/components/text';
import { colors, radius, spacing } from '@/constants/theme';
import { formatLongDate, startOfDay } from '@/lib/calendar';
import { useAsyncData } from '@/hooks/use-async-data';
import { useDatabase } from '@/db/database-provider';
import { useProfile } from '@/state/profile-context';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { useTrainedDays } from '@/hooks/use-trained-days';
import { useWorkoutFeed } from '@/hooks/use-workout-feed';
import { useSkin } from '@/skins/skin-context';

/**
 * Home.
 *
 * The greeting, the week's lift count and the training calendar, then the feed
 * of finished workouts. The options menu sits on the greeting's line, at the
 * top of the screen. The button that starts a workout floats over the bottom of
 * the feed, just above the tab bar, so the list runs beneath it.
 * The feed starts with ten sessions and appends more as the screen is scrolled.
 * Everything else lives behind the "..." menu. Pressing the Home tab while
 * already on it scrolls the screen back to the top.
 */

/**
 * Space the feed leaves under its last card for the floating action, so a
 * finished workout never sits under the button at the end of the list.
 */
const FEED_FLOATING_ACTION_INSET = 64;

export default function HomeTab() {
  const router = useRouter();
  const scrollRef = useRef<ScrollViewInstance>(null);
  useScrollToTop(scrollRef);
  const database = useDatabase();
  const { profile } = useProfile();
  const { skin } = useSkin();
  const { days, loading, error: daysError } = useTrainedDays();
  const {
    items: feed,
    loading: feedLoading,
    loadingMore,
    error: feedError,
    loadMore,
    reload: reloadFeed,
  } = useWorkoutFeed();
  useRefreshOnFocus(reloadFeed);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const dayLoader = useCallback(async () => {
    if (selectedDay === null) return [];
    const sessions = await database.listSessions({ limit: 100 });
    return sessions.filter((session) => startOfDay(session.startedAt) === selectedDay);
  }, [database, selectedDay]);
  const {
    data: daySessions,
    loading: dayLoading,
    error: dayError,
    reload: reloadDaySessions,
  } = useAsyncData(dayLoader);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      if (contentOffset.y + layoutMeasurement.height >= contentSize.height - 240) {
        loadMore();
      }
    },
    [loadMore]
  );

  if (!profile) {
    return <Redirect href="/onboarding" />;
  }

  const closeMenu = () => setMenuOpen(false);

  return (
    <Screen
      scrollRef={scrollRef}
      bottomInset={FEED_FLOATING_ACTION_INSET}
      floatingFooter
      onScroll={handleScroll}
      testID="home-scroll"
      footer={
        <Button
          label="Start workout"
          onPress={() => router.push('/start')}
          testID="home-start-workout"
        />
      }>
      {menuOpen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close options"
          onPress={closeMenu}
          style={[styles.backdrop, { backgroundColor: skin.background }]}
          testID="home-menu-backdrop"
        />
      ) : null}

      <View style={styles.header}>
        <Text variant="title" style={styles.greeting}>
          Hello, {profile.name}
        </Text>
        <OptionsMenu
          open={menuOpen}
          onToggle={() => setMenuOpen((open) => !open)}
          options={[
            {
              label: 'Your workouts',
              testID: 'home-menu-workouts',
              onPress: () => {
                closeMenu();
                router.push('/workouts');
              },
            },
            {
              label: 'New workout',
              testID: 'home-menu-new',
              onPress: () => {
                closeMenu();
                router.push('/plans/new?returnTo=workouts');
              },
            },
          ]}
        />
      </View>

      {loading ? null : (
        <View style={styles.activity}>
          <WorkoutCount />
          {daysError ? null : (
            <MonthlyActivity
              trainedDays={new Set(days)}
              onDayPress={(day) => setSelectedDay(day)}
            />
          )}
        </View>
      )}

      <View style={styles.feed} testID="home-feed">
        <Text variant="heading">Workout feed</Text>

        {feedLoading ? (
          <LoadingState lines={3} />
        ) : feed.length === 0 ? (
          <EmptyState
            title="No workouts yet"
            description="Finished workouts will appear here."
            compact
          />
        ) : (
          <View style={styles.feedList}>
            {feed.map((session) => (
              <WorkoutFeedCard
                key={session.id}
                session={session}
                profileName={profile.name}
                onPress={() => router.push(`/sessions/${session.id}`)}
              />
            ))}
          </View>
        )}

        {loadingMore ? (
          <Text variant="caption" tone="textTertiary" align="center" testID="feed-loading-more">
            Loading more…
          </Text>
        ) : null}
        {feedError ? (
          <Text variant="caption" tone="danger" align="center">
            Some workouts could not be loaded.
          </Text>
        ) : null}
      </View>

      <BottomSheet
        visible={selectedDay !== null}
        onClose={() => setSelectedDay(null)}
        title={selectedDay ? formatLongDate(selectedDay) : undefined}
        testID="day-detail">
        {dayLoading ? (
          <Text variant="caption" tone="textTertiary">
            Loading…
          </Text>
        ) : dayError ? (
          <ErrorState
            title="Could not load this day"
            description="Your workouts are still on this device. Try again to read them."
            onRetry={reloadDaySessions}
            testID="day-error"
          />
        ) : (daySessions ?? []).length === 0 ? (
          <Text variant="caption" tone="textTertiary">
            No workouts logged this day.
          </Text>
        ) : (
          <View style={styles.dayList}>
            {(daySessions ?? []).map((session) => (
              <Pressable
                key={session.id}
                accessibilityRole="button"
                onPress={() => {
                  setSelectedDay(null);
                  router.push(`/sessions/${session.id}`);
                }}
                style={({ pressed }) => [
                  styles.daySession,
                  { backgroundColor: skin.surface, borderColor: skin.border },
                  pressed ? { backgroundColor: skin.surfaceMuted } : null,
                ]}
                testID={`day-session-${session.id}`}>
                <View style={styles.daySessionText}>
                  <Text variant="bodyStrong">{session.title ?? 'Workout'}</Text>
                  <Text variant="caption" tone="textTertiary">
                    {session.setsLogged} sets
                    {session.status === 'in_progress' ? ' · in progress' : ''}
                    {session.status === 'abandoned' ? ' · abandoned' : ''}
                  </Text>
                </View>
                <Text variant="label">{session.durationSeconds ? `${Math.round(session.durationSeconds / 60)} min` : ''}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
    // Washes the greeting back while the menu is open, so the options read as
    // the only thing in focus.
    opacity: 0.92,
  },
  header: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.base,
    zIndex: 20,
  },
  greeting: {
    flexShrink: 1,
  },
  activity: {
    marginTop: spacing.xl,
    gap: spacing.md,
  },
  feed: {
    marginTop: spacing.xxl,
    gap: spacing.md,
  },
  feedList: {
    gap: spacing.md,
  },
  dayList: {
    gap: spacing.sm,
  },
  daySession: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
    paddingVertical: spacing.base,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  daySessionText: {
    flex: 1,
    gap: 2,
  },
});
