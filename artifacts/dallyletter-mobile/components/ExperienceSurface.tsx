import React, { ReactNode, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, StyleProp, ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

type ExperienceSurfaceProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  animated?: boolean;
};

export function ExperienceSurface({ children, style, animated = true }: ExperienceSurfaceProps) {
  const shimmer = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (active) setReduceMotion(value);
    }).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!animated || reduceMotion) {
      shimmer.stopAnimation();
      shimmer.setValue(0.18);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 0.58, duration: 2200, useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0.18, duration: 2200, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [animated, reduceMotion, shimmer]);

  return (
    <Animated.View style={[{ position: "relative", overflow: "hidden" }, style]}>
      {children}
      <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 12, right: 12, height: 1, opacity: shimmer }}>
        <LinearGradient colors={["transparent", "#E7C66C", "#C9D4E2", "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
      </Animated.View>
    </Animated.View>
  );
}
