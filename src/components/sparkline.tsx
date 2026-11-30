import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useSkin } from '@/skins/skin-context';
import { sparklinePath } from '@/workouts/progress';

export type SparklineProps = {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
  testID?: string;
};

/**
 * The shape of a series, with no axes and no labels.
 *
 * On a dashboard card it is a hint — enough to tell a rise from a fall at a
 * glance — so the latest value is the only thing marked.
 */
export function Sparkline({
  values,
  width = 92,
  height = 40,
  color,
  testID,
}: SparklineProps) {
  const { skin } = useSkin();
  const stroke = color ?? skin.chart;
  const { line, area, last } = sparklinePath(values, width, height);

  if (!last) {
    return <View style={{ width, height }} testID={testID} />;
  }

  return (
    <Svg width={width} height={height} testID={testID}>
      {area ? <Path d={area} fill={stroke} fillOpacity={0.12} /> : null}
      {line ? (
        <Path
          d={line}
          stroke={stroke}
          strokeWidth={1.6}
          strokeLinejoin="round"
          strokeLinecap="round"
          fill="none"
        />
      ) : null}
      <Circle cx={last.x} cy={last.y} r={2.6} fill={stroke} />
    </Svg>
  );
}
