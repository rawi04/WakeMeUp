import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';

export type SolMood = 'sleeping' | 'awake' | 'happy';

const RAYS = 10;

/**
 * Sol, Rise's sun mascot. Built from plain views so it needs no image assets
 * or native modules. Decorative: screens describe the state in text too.
 */
export function Sol({ mood = 'awake', size = 120 }: { mood?: SolMood; size?: number }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const face = size * 0.62;

  const spin = useSharedValue(0);
  const bob = useSharedValue(0);
  const blink = useSharedValue(1);
  const snore = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    spin.value = withRepeat(withTiming(1, { duration: mood === 'sleeping' ? 60000 : 24000, easing: Easing.linear }), -1);
    bob.value = withRepeat(withTiming(1, { duration: mood === 'sleeping' ? 2600 : 1600, easing: Easing.inOut(Easing.sin) }), -1, true);
    if (mood === 'awake') {
      blink.value = withRepeat(withSequence(withDelay(2800, withTiming(0.1, { duration: 90 })), withTiming(1, { duration: 120 })), -1);
    }
    if (mood === 'sleeping') {
      snore.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.out(Easing.quad) }), -1);
    }
  }, [mood, reduceMotion, spin, bob, blink, snore]);

  const raysStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));
  const bodyStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (bob.value - 0.5) * size * 0.05 }, { scale: mood === 'sleeping' ? 1 + bob.value * 0.025 : 1 }],
  }));
  const eyeStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: blink.value }] }));
  const zStyle = useAnimatedStyle(() => ({
    opacity: 1 - snore.value,
    transform: [{ translateY: -snore.value * size * 0.22 }, { translateX: -snore.value * size * 0.08 }, { scale: 0.7 + snore.value * 0.5 }],
  }));

  const ink = colors.sunInk;
  const eyeGap = face * 0.3;
  const eyeSize = face * 0.11;

  return (
    <View
      style={{ width: size, height: size }}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[StyleSheet.absoluteFill, raysStyle]}>
        {Array.from({ length: RAYS }, (_, i) => (
          <View
            key={i}
            style={[
              styles.center,
              { transform: [{ rotate: `${(360 / RAYS) * i}deg` }, { translateY: -size * 0.4 }] },
            ]}
          >
            <View style={{ width: size * 0.07, height: size * 0.16, borderRadius: size, backgroundColor: colors.sun, opacity: mood === 'sleeping' ? 0.55 : 1 }} />
          </View>
        ))}
      </Animated.View>

      <Animated.View style={[styles.center, bodyStyle]}>
        <View style={{ width: face, height: face, borderRadius: face, backgroundColor: colors.sun, alignItems: 'center', justifyContent: 'center' }}>
          {/* eyes */}
          <View style={{ flexDirection: 'row', gap: eyeGap, marginTop: -face * 0.06 }}>
            {[0, 1].map((i) =>
              mood === 'awake' ? (
                <Animated.View key={i} style={[{ width: eyeSize, height: eyeSize * 1.3, borderRadius: eyeSize, backgroundColor: ink }, eyeStyle]} />
              ) : (
                // closed (sleeping) or smiling (happy) eyes: a half ring
                <View
                  key={i}
                  style={{
                    width: eyeSize * 1.7,
                    height: eyeSize * 0.9,
                    borderColor: ink,
                    borderWidth: eyeSize * 0.32,
                    borderTopWidth: mood === 'happy' ? eyeSize * 0.32 : 0,
                    borderBottomWidth: mood === 'happy' ? 0 : eyeSize * 0.32,
                    borderTopLeftRadius: mood === 'happy' ? eyeSize : 0,
                    borderTopRightRadius: mood === 'happy' ? eyeSize : 0,
                    borderBottomLeftRadius: mood === 'happy' ? 0 : eyeSize,
                    borderBottomRightRadius: mood === 'happy' ? 0 : eyeSize,
                  }}
                />
              ),
            )}
          </View>
          {/* cheeks */}
          <View style={{ flexDirection: 'row', gap: eyeGap * 1.6, marginTop: face * 0.04 }}>
            {[0, 1].map((i) => (
              <View key={i} style={{ width: face * 0.13, height: face * 0.08, borderRadius: face, backgroundColor: colors.blush, opacity: 0.55 }} />
            ))}
          </View>
          {/* mouth */}
          <View
            style={{
              marginTop: -face * 0.04,
              width: mood === 'happy' ? face * 0.3 : mood === 'awake' ? face * 0.2 : face * 0.1,
              height: mood === 'happy' ? face * 0.15 : mood === 'awake' ? face * 0.09 : face * 0.06,
              borderColor: ink,
              borderWidth: face * 0.035,
              borderTopWidth: mood === 'sleeping' ? face * 0.035 : 0,
              borderBottomLeftRadius: face,
              borderBottomRightRadius: face,
              borderTopLeftRadius: mood === 'sleeping' ? face : 0,
              borderTopRightRadius: mood === 'sleeping' ? face : 0,
              backgroundColor: mood === 'happy' ? ink : 'transparent',
            }}
          />
        </View>
      </Animated.View>

      {mood === 'sleeping' ? (
        <Animated.Text style={[{ position: 'absolute', left: size * 0.08, top: size * 0.1, color: colors.textSecondary, fontSize: size * 0.16, fontFamily: 'BricolageGrotesque_700Bold' }, zStyle]}>
          z
        </Animated.Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
});
