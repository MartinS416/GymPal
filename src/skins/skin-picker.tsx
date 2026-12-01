import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Text } from '@/components/text';
import { colors, radius, spacing } from '@/constants/theme';
import { SkinPreview } from '@/skins/skin-backdrop';
import { useSkin } from '@/skins/skin-context';
import { SKINS } from '@/skins/skins';

/**
 * The skin grid.
 *
 * Two columns on a phone, three once the content column widens (the same
 * 700 pt breakpoint `Screen` uses). New skins only have to be added to
 * `SKINS`; the grid wraps them without any layout work. The selected tile is
 * marked by its border so the label can stay readable on a narrow screen.
 */
export function SkinPicker() {
  const { skinId, isSkinUnlocked, selectSkin, skin: activeSkin } = useSkin();
  const { width } = useWindowDimensions();
  const wide = width >= 700;
  const showOnLabel = width >= 360;

  return (
    <View style={styles.grid}>
      {SKINS.map((skin) => {
        const selected = skin.id === skinId;
        const locked = !isSkinUnlocked(skin);
        return (
          <Pressable
            key={skin.id}
            accessibilityRole="button"
            accessibilityLabel={`${skin.name}. ${skin.description}${locked ? ' Locked.' : selected ? ' Selected.' : ''}`}
            accessibilityState={{ selected, disabled: locked }}
            disabled={locked}
            onPress={() => selectSkin(skin.id)}
            testID={`settings-skin-${skin.id}`}
            style={({ pressed }) => [
              styles.tile,
              wide ? styles.tileWide : styles.tileNarrow,
              selected ? [styles.tileSelected, { borderColor: activeSkin.text }] : null,
              pressed && !locked ? styles.tilePressed : null,
            ]}>
            <SkinPreview skin={skin} />
            <View style={styles.footer}>
              <Text variant="bodyStrong" numberOfLines={1} style={styles.name}>
                {skin.name}
              </Text>
              {selected && showOnLabel ? (
                <Text variant="label">On</Text>
              ) : locked ? (
                <Text variant="label" tone="textTertiary">Locked</Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    marginTop: spacing.base,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.md,
    rowGap: spacing.md,
  },
  tile: {
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  tileNarrow: {
    width: '47%',
  },
  tileWide: {
    width: '31.5%',
  },
  tileSelected: {
    borderColor: colors.text,
  },
  tilePressed: {
    opacity: 0.7,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingHorizontal: spacing.xxs,
  },
  name: {
    flexShrink: 1,
  },
});
