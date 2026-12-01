import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Divider } from '@/components/card';
import { Text } from '@/components/text';
import { radius, spacing } from '@/constants/theme';
import { useDatabase } from '@/db/database-provider';
import { useHaptics } from '@/hooks/use-haptics';
import { useNow } from '@/hooks/use-now';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { formatMonth } from '@/lib/calendar';
import { SkinPreview } from '@/skins/skin-backdrop';
import { useSkin } from '@/skins/skin-context';
import { SKINS, type Skin } from '@/skins/skins';
import { useMonthlyTraining } from '@/skins/use-monthly-training';

/** One roll is earned after this many different training days in a month. */
export const MONTHLY_ROLL_DAYS = 10;

export const CASE_CARD_WIDTH = 100;
export const CASE_CARD_GAP = 8;
export const CASE_CARD_SLOT = CASE_CARD_WIDTH + CASE_CARD_GAP;
export const CASE_REEL_LENGTH = 36;
export const CASE_START_INDEX = 4;
export const CASE_TARGET_INDEX = 30;
const SPIN_FAST_MS = 1300;
const SPIN_SLOW_MS = 3300;
const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const CASE_PANEL_MAX_WIDTH = 430;

/**
 * The reel is built from the complete skin catalogue so the case feels like a
 * collection, while the result is planted at the target index. The target is
 * near the end so there are enough cards on both sides when it lands.
 */
export function buildCaseReel(result: Skin): Skin[] {
  const reel = Array.from(
    { length: CASE_REEL_LENGTH },
    (_, index) => SKINS[index % SKINS.length]
  );
  reel[CASE_TARGET_INDEX] = result;
  return reel;
}

/** Align a card's centre with the middle of the reel viewport. */
export function caseCardCentreX(viewportWidth: number): number {
  return viewportWidth / 2 - CASE_CARD_WIDTH / 2;
}

/** Start with cards on both sides of the viewport rather than one lone card. */
export function caseStartX(viewportWidth: number): number {
  return caseCardCentreX(viewportWidth) - CASE_START_INDEX * CASE_CARD_SLOT;
}

export function caseTargetX(viewportWidth: number): number {
  return caseCardCentreX(viewportWidth) - CASE_TARGET_INDEX * CASE_CARD_SLOT;
}

type CasePhase = 'spinning' | 'revealed' | 'error';

export type SkinCaseModalProps = {
  visible: boolean;
  result: Skin | null;
  onClose: () => void;
  /** Claims the result. Returning false shows the already-used message. */
  onFinished: () => boolean;
  monthLabel?: string;
  /** Test and accessibility hook; the real modal reads the OS setting. */
  reduceMotion?: boolean;
};

/**
 * A CS2-style case opening.
 *
 * The reel starts fast and then eases out for the last third of the travel, so
 * the final card settles under the centre marker. Reduced-motion users get the
 * result immediately instead of the long spin. The result is only claimed when
 * the reel stops, so closing the app mid-spin cannot silently spend the roll.
 */
export function SkinCaseModal({
  visible,
  result,
  onClose,
  onFinished,
  monthLabel,
  reduceMotion,
}: SkinCaseModalProps) {
  const insets = useSafeAreaInsets();
  const { skin } = useSkin();
  const { width: windowWidth } = useWindowDimensions();
  const [phase, setPhase] = useState<CasePhase>('spinning');
  const [translateX] = useState(() => new Animated.Value(0));
  // The panel is centred with a fixed maximum width, so the reel's inner width
  // is known without waiting for a layout pass. That lets the spin start on the
  // first frame and keeps the web and native behaviour identical.
  const panelWidth = Math.min(windowWidth - spacing.xl * 2, CASE_PANEL_MAX_WIDTH);
  const reelWidth = Math.max(0, panelWidth - spacing.base * 2);
  const finishedRef = useRef(false);
  const cancelRequestedRef = useRef(false);
  const finishRef = useRef(onFinished);
  const closeRef = useRef(onClose);

  const requestClose = useCallback(() => {
    cancelRequestedRef.current = true;
    closeRef.current();
  }, []);

  useEffect(() => {
    finishRef.current = onFinished;
  }, [onFinished]);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!visible || !result || reelWidth === 0) {
      return;
    }

    let cancelled = false;
    let animation: Animated.CompositeAnimation | null = null;
    cancelRequestedRef.current = false;

    const finish = () => {
      if (cancelled || finishedRef.current || cancelRequestedRef.current) {
        return;
      }
      finishedRef.current = true;
      const claimed = finishRef.current();
      setPhase(claimed ? 'revealed' : 'error');
    };

    const start = (reduced: boolean) => {
      if (cancelled) {
        return;
      }
      if (reduced) {
        finish();
        return;
      }

      const startX = caseStartX(reelWidth);
      const targetX = caseTargetX(reelWidth);
      translateX.setValue(startX);

      // The first leg is deliberately linear and fast. The second leg starts
      // at roughly the same speed and eases away to a stop, which is the
      // familiar case-opening rhythm rather than a plain fade-out.
      animation = Animated.sequence([
        Animated.timing(translateX, {
          toValue: startX + (targetX - startX) * 0.56,
          duration: SPIN_FAST_MS,
          easing: Easing.linear,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(translateX, {
          toValue: targetX,
          duration: SPIN_SLOW_MS,
          easing: Easing.out(Easing.poly(4)),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]);

      animation.start(({ finished }) => {
        if (finished) {
          finish();
        }
      });
    };

    if (typeof reduceMotion === 'boolean') {
      start(reduceMotion);
    } else {
      void AccessibilityInfo.isReduceMotionEnabled()
        .then(start)
        .catch(() => start(false));
    }

    return () => {
      cancelled = true;
      animation?.stop();
    };
  }, [visible, result, reelWidth, reduceMotion, translateX]);

  if (!visible || !result) {
    return null;
  }

  const reel = buildCaseReel(result);
  const revealed = phase === 'revealed';
  const errored = phase === 'error';

  return (
    <Modal
      transparent
      visible
      animationType="fade"
      statusBarTranslucent
      onRequestClose={requestClose}
      testID="skin-case-modal">
      <View style={[styles.modalRoot, { backgroundColor: skin.scrim }]}>
        <View
          accessibilityViewIsModal
          style={[
            styles.casePanel,
            {
              width: panelWidth,
              backgroundColor: skin.inverted,
              borderColor: skin.borderStrong,
              paddingBottom: Math.max(insets.bottom, spacing.base),
            },
          ]}>
          <View style={styles.caseHeader}>
            <View style={styles.caseHeaderText}>
              <Text variant="eyebrow" color={skin.onInvertedMuted}>
                {monthLabel ? `MONTHLY DROP · ${monthLabel.toUpperCase()}` : 'MONTHLY DROP'}
              </Text>
              <Text variant="heading" color={skin.textOnInverted}>
                {revealed ? 'Skin unlocked' : errored ? 'Roll unavailable' : 'Opening your case'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                phase === 'spinning' ? 'Cancel case opening' : 'Close case'
              }
              onPress={requestClose}
              hitSlop={12}
              testID="skin-case-close">
              <Text variant="caption" color={skin.onInvertedMuted}>
                {phase === 'spinning' ? 'Cancel' : 'Close'}
              </Text>
            </Pressable>
          </View>

          <View
            style={[
              styles.reelViewport,
              {
                backgroundColor: skin.onInvertedSoft,
                borderColor: skin.onInvertedSoft,
              },
            ]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants">
            <Animated.View style={[styles.reel, { transform: [{ translateX }] }]}>
              {reel.map((item, index) => (
                <CaseCard
                  key={`${item.id}-${index}`}
                  item={item}
                  highlighted={revealed && index === CASE_TARGET_INDEX}
                />
              ))}
            </Animated.View>

            <View pointerEvents="none" style={styles.centerMarker}>
              <View style={[styles.markerTop, { borderBottomColor: skin.accent }]} />
              <View style={[styles.markerLine, { backgroundColor: skin.accent }]} />
              <View style={[styles.markerBottom, { borderTopColor: skin.accent }]} />
            </View>
          </View>

          {revealed ? (
            <View style={styles.result} testID="skin-case-result">
              <Text
                variant="title"
                color={skin.textOnInverted}
                align="center"
                accessibilityLiveRegion="polite">
                {result.name}
              </Text>
              <Text variant="caption" color={skin.onInvertedMuted} align="center">
                {result.description}
              </Text>
              <View style={[styles.equipped, { backgroundColor: skin.accent }]}>
                <Text variant="label" color={skin.onAccent}>
                  Equipped
                </Text>
              </View>
              <Button
                label="Done"
                onPress={requestClose}
                inverted
                testID="skin-case-done"
              />
            </View>
          ) : errored ? (
            <View style={styles.result} testID="skin-case-result">
              <Text variant="body" color={skin.textOnInverted} align="center">
                This roll is no longer available. Close the case and check the
                drop card for your next try.
              </Text>
              <Button
                label="Close"
                onPress={requestClose}
                variant="secondary"
                inverted
                testID="skin-case-done"
              />
            </View>
          ) : (
            <Text
              variant="caption"
              color={skin.onInvertedMuted}
              align="center"
              style={styles.spinningLabel}>
              Spinning the case…
            </Text>
          )}

          <Text variant="caption" color={skin.onInvertedFaint} align="center">
            {MONTHLY_ROLL_DAYS} completed workout days · one roll each month
          </Text>
        </View>
      </View>
    </Modal>
  );
}

function CaseCard({ item, highlighted }: { item: Skin; highlighted: boolean }) {
  return (
    <View
      style={[
        styles.caseCard,
        {
          backgroundColor: item.surface,
          borderColor: highlighted ? item.accent : item.border,
        },
      ]}>
      {highlighted ? <SkinPreview skin={item} /> : <MiniSkinPreview skin={item} />}
      <Text variant="label" color={item.text} numberOfLines={1} style={styles.caseCardName}>
        {item.name}
      </Text>
    </View>
  );
}

/**
 * A light palette card for the spinning reel.
 *
 * The full SkinPreview renders an SVG wash and, for Seigaiha, a full wave
 * pattern. Thirty-six of those inside a moving strip is a costly first paint,
 * so only the revealed result uses the full preview; the rest of the reel is
 * this cheap composition of the same palette surfaces.
 */
function MiniSkinPreview({ skin }: { skin: Skin }) {
  return (
    <View
      style={[
        styles.miniPreview,
        {
          backgroundColor: skin.gradient?.[0] ?? skin.background,
          borderColor: skin.border,
        },
      ]}>
      <View
        style={[
          styles.miniCard,
          { backgroundColor: skin.surface, borderColor: skin.border },
        ]}>
        <View style={[styles.miniTitle, { backgroundColor: skin.text }]} />
        <View style={[styles.miniSub, { backgroundColor: skin.textTertiary }]} />
        <View style={styles.miniRow}>
          <View style={[styles.miniPill, { backgroundColor: skin.accent }]} />
          <View style={[styles.miniDot, { backgroundColor: skin.chart }]} />
          <View style={[styles.miniDot, { backgroundColor: skin.chart }]} />
          <View style={[styles.miniDot, { backgroundColor: skin.chart }]} />
        </View>
      </View>
    </View>
  );
}

/**
 * The monthly roll card inside Appearance.
 *
 * It reads the month's completed training days from the encrypted database,
 * counts distinct local days, and keeps the one-claim-per-month state in the
 * skin store. The case modal is owned here so Settings stays a simple screen.
 */
export function SkinRoll() {
  const database = useDatabase();
  const {
    skin,
    lastRollMonth,
    rollCreditMonth,
    hydrated,
    isSkinUnlocked,
    earnRoll,
    claimRoll,
  } = useSkin();
  const haptics = useHaptics();
  const now = useNow(60_000);
  const {
    month: currentMonth,
    monthStart,
    previousMonth,
    currentDays,
    previousDays,
    loading,
    failed: failedToLoad,
    reload,
  } = useMonthlyTraining(database, now);
  useRefreshOnFocus(reload);

  const currentCount = currentDays?.length ?? 0;
  const previousCount = previousDays?.length ?? 0;
  const dayCount = Math.min(currentCount, MONTHLY_ROLL_DAYS);
  const candidates = useMemo(
    () => SKINS.filter((candidate) => !isSkinUnlocked(candidate)),
    [isSkinUnlocked]
  );
  const rolledThisMonth = lastRollMonth === currentMonth;
  const allCollected = candidates.length === 0;
  const ready = Boolean(rollCreditMonth) && !allCollected;
  const remaining = Math.max(0, MONTHLY_ROLL_DAYS - dayCount);

  const [caseOpen, setCaseOpen] = useState(false);
  const [result, setResult] = useState<Skin | null>(null);

  // A roll is earned from completed days, but it is stored as a credit rather
  // than being tied to the month that produced it. That keeps a roll earned on
  // the last day of a month collectable after the calendar rolls over.
  const awaitingEarn =
    hydrated &&
    !loading &&
    !failedToLoad &&
    !allCollected &&
    !rollCreditMonth &&
    !rolledThisMonth &&
    (currentCount >= MONTHLY_ROLL_DAYS ||
      (previousCount >= MONTHLY_ROLL_DAYS && lastRollMonth !== previousMonth));

  useEffect(() => {
    if (!awaitingEarn) {
      return;
    }
    // The older unclaimed month wins when both qualify: a roll earned in the
    // last month should not be skipped just because this month also reached
    // ten days. Once it is spent, the current month's roll can be earned.
    if (
      previousCount >= MONTHLY_ROLL_DAYS &&
      lastRollMonth !== previousMonth
    ) {
      earnRoll(previousMonth);
    } else if (
      currentCount >= MONTHLY_ROLL_DAYS &&
      lastRollMonth !== currentMonth
    ) {
      earnRoll(currentMonth);
    }
  }, [
    awaitingEarn,
    currentCount,
    currentMonth,
    earnRoll,
    lastRollMonth,
    previousCount,
    previousMonth,
  ]);

  const openCase = useCallback(() => {
    if (!ready || candidates.length === 0) {
      return;
    }
    const picked = candidates[Math.floor(Math.random() * candidates.length)] ?? candidates[0];
    haptics.press();
    setResult(picked);
    setCaseOpen(true);
  }, [candidates, haptics, ready]);

  const finishCase = useCallback(() => {
    if (!result) {
      return false;
    }
    const claimed = claimRoll(result.id);
    if (claimed) {
      haptics.success();
    }
    return claimed;
  }, [claimRoll, haptics, result]);

  const closeCase = useCallback(() => {
    setCaseOpen(false);
    setResult(null);
  }, []);

  let status: string;
  if (allCollected) {
    status = 'Every skin is collected. The case is complete.';
  } else if (rollCreditMonth) {
    status =
      rollCreditMonth === currentMonth
        ? 'Roll ready. Open the case to unlock one skin.'
        : `Roll ready from ${formatMonthKey(rollCreditMonth)}. Open it whenever you like.`;
  } else if (loading) {
    status = 'Checking this month’s training…';
  } else if (failedToLoad) {
    status = 'Could not check this month’s training. Try again from this screen.';
  } else if (rolledThisMonth) {
    status = `Roll used for ${formatMonth(monthStart)}. A new roll arrives next month.`;
  } else if (
    previousCount >= MONTHLY_ROLL_DAYS &&
    lastRollMonth !== previousMonth
  ) {
    status = `Roll earned in ${formatMonthKey(previousMonth)}. Preparing it…`;
  } else if (currentCount >= MONTHLY_ROLL_DAYS) {
    status = 'Ten days reached. Preparing your roll…';
  } else {
    status = `${remaining} more completed workout ${
      remaining === 1 ? 'day' : 'days'
    } this month. Two workouts in one day count once.`;
  }

  // A failed progress lookup must not strand the card: the button becomes a
  // retry, unless an already-earned credit can still be opened.
  const retryable = failedToLoad && !rollCreditMonth && !allCollected;

  let buttonLabel: string;
  if (allCollected) {
    buttonLabel = 'All skins collected';
  } else if (rollCreditMonth) {
    buttonLabel = 'Open monthly case';
  } else if (loading) {
    buttonLabel = 'Checking this month…';
  } else if (retryable) {
    buttonLabel = 'Try again';
  } else if (rolledThisMonth) {
    buttonLabel = 'Roll used this month';
  } else if (awaitingEarn) {
    buttonLabel = 'Preparing roll…';
  } else {
    buttonLabel = `Roll locked · ${dayCount}/${MONTHLY_ROLL_DAYS}`;
  }

  return (
    <View
      style={[
        styles.rollCard,
        { backgroundColor: skin.surfaceMuted, borderColor: skin.border },
      ]}
      testID="settings-skin-roll">
      <Divider style={[styles.rollDivider, { backgroundColor: skin.border }]} />

      <View style={styles.rollHeader}>
        <View style={styles.rollHeaderText}>
          <Text variant="eyebrow" tone="textSecondary">
            MONTHLY DROP
          </Text>
          <Text variant="subheading">Skin case</Text>
        </View>
        <CaseMark skin={skin} />
      </View>

      <Text variant="caption" tone="textSecondary" style={styles.rollDescription}>
        Complete a workout on {MONTHLY_ROLL_DAYS} different days this month to
        earn one roll. Two workouts in one day count once.
      </Text>

      <View style={styles.progressRow}>
        <View style={styles.pips}>
          {Array.from({ length: MONTHLY_ROLL_DAYS }, (_, index) => (
            <View
              key={index}
              style={[
                styles.pip,
                {
                  backgroundColor: index < dayCount ? skin.accent : skin.surface,
                  borderColor: index < dayCount ? skin.accent : skin.borderStrong,
                },
              ]}
            />
          ))}
        </View>
        <Text
          variant="label"
          tone="textSecondary"
          accessibilityLabel={`${dayCount} of ${MONTHLY_ROLL_DAYS} different completed workout days this month`}
          testID="settings-skin-roll-progress">
          {dayCount}/{MONTHLY_ROLL_DAYS}
        </Text>
      </View>

      <Text
        variant="caption"
        tone={failedToLoad && !rollCreditMonth ? 'danger' : 'textSecondary'}
        accessibilityLiveRegion="polite"
        testID="settings-skin-roll-status">
        {status}
      </Text>

      <Button
        label={buttonLabel}
        onPress={retryable ? reload : openCase}
        variant={ready ? 'primary' : 'secondary'}
        size="md"
        disabled={!ready && !retryable}
        loading={!retryable && loading && !rollCreditMonth}
        testID="settings-skin-roll-open"
      />

      <Text variant="caption" tone="textTertiary" style={styles.rollFootnote}>
        {formatMonth(monthStart)} · {candidates.length} skin
        {candidates.length === 1 ? '' : 's'} left
      </Text>

      {caseOpen && result ? (
        <SkinCaseModal
          visible
          result={result}
          onClose={closeCase}
          onFinished={finishCase}
          monthLabel={formatMonthKey(rollCreditMonth ?? currentMonth)}
        />
      ) : null}
    </View>
  );
}

function formatMonthKey(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  return formatMonth(new Date(year, monthNumber - 1, 1).getTime());
}

function CaseMark({ skin }: { skin: Skin }) {
  return (
    <View style={styles.caseMark} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View
        style={[
          styles.caseSlip,
          {
            backgroundColor: skin.chart,
            transform: [{ rotate: '-15deg' }, { translateX: -7 }],
          },
        ]}
      />
      <View
        style={[
          styles.caseSlip,
          {
            backgroundColor: skin.accent,
            transform: [{ rotate: '15deg' }, { translateX: 7 }],
          },
        ]}
      />
      <View
        style={[
          styles.caseFront,
          { backgroundColor: skin.inverted, borderColor: skin.borderStrong },
        ]}>
        <View style={[styles.caseLid, { backgroundColor: skin.accent }]} />
        <Text variant="label" color={skin.textOnInverted}>
          {MONTHLY_ROLL_DAYS}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rollCard: {
    marginTop: spacing.base,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: spacing.base,
    gap: spacing.md,
  },
  rollDivider: {
    marginHorizontal: -spacing.base,
    marginTop: -spacing.base,
    marginBottom: 0,
  },
  rollHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
  },
  rollHeaderText: {
    flex: 1,
    gap: spacing.xxs,
  },
  caseMark: {
    width: 52,
    height: 58,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  caseSlip: {
    position: 'absolute',
    top: 3,
    width: 28,
    height: 40,
    borderRadius: 7,
    opacity: 0.82,
  },
  caseFront: {
    width: 42,
    height: 32,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    zIndex: 2,
  },
  caseLid: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 7,
    opacity: 0.9,
  },
  rollDescription: {
    marginTop: -spacing.xs,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  pips: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
  },
  pip: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rollFootnote: {
    marginTop: -spacing.xs,
  },
  modalRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  casePanel: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.xl,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.base,
    gap: spacing.base,
    shadowColor: '#000000',
    shadowOpacity: 0.32,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 12 },
    elevation: 20,
  },
  caseHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.base,
  },
  caseHeaderText: {
    flex: 1,
    gap: spacing.xxs,
  },
  reelViewport: {
    height: 138,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  reel: {
    flexDirection: 'row',
    alignItems: 'center',
    height: '100%',
  },
  caseCard: {
    width: CASE_CARD_WIDTH,
    padding: 4,
    marginRight: CASE_CARD_GAP,
    borderRadius: radius.md,
    borderWidth: 2,
    gap: spacing.xs,
  },
  caseCardName: {
    paddingHorizontal: 2,
  },
  miniPreview: {
    height: 84,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 8,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  miniCard: {
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 7,
    gap: 4,
  },
  miniTitle: {
    height: 4,
    width: '62%',
    borderRadius: 2,
  },
  miniSub: {
    height: 3,
    width: '40%',
    borderRadius: 2,
    opacity: 0.6,
  },
  miniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  miniPill: {
    width: 26,
    height: 8,
    borderRadius: 4,
  },
  miniDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  centerMarker: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: '50%',
    width: 12,
    marginLeft: -6,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  markerTop: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderBottomWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  markerLine: {
    flex: 1,
    width: 2,
    marginVertical: 2,
    borderRadius: 1,
  },
  markerBottom: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  result: {
    alignItems: 'stretch',
    gap: spacing.sm,
  },
  equipped: {
    alignSelf: 'center',
    borderRadius: radius.pill,
    paddingVertical: spacing.xxs,
    paddingHorizontal: spacing.sm,
  },
  spinningLabel: {
    minHeight: 38,
  },
});
