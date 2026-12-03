import React, { ReactNode, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, StyleProp, ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

type ExperienceSurfaceProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  animated?: boolean;
  variant?: "standard" | "highlight" | "quiet";
};

const surfaceVariants = {
  standard: {
    borderColor: "rgba(198,216,237,0.24)",
    gradient: ["rgba(43,72,104,0.48)", "rgba(17,39,64,0.14)"] as const,
    glow: "rgba(2,9,20,0.22)",
  },
  highlight: {
    borderColor: "rgba(231,198,108,0.48)",
    gradient: ["rgba(231,198,108,0.09)", "rgba(25,54,83,0.32)"] as const,
    glow: "rgba(231,198,108,0.08)",
  },
  quiet: {
    borderColor: "rgba(174,194,218,0.12)",
    gradient: ["rgba(32,59,87,0.28)", "rgba(7,20,38,0.12)"] as const,
    glow: "rgba(2,9,20,0.12)",
  },
};

export function ExperienceSurface({
  children,
  style,
  animated = true,
  variant = "standard",
}: ExperienceSurfaceProps) {
  const shimmer = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);
  const palette = surfaceVariants[variant];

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
        Animated.timing(shimmer, { toValue: 0.58, duration: 2600, useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0.18, duration: 2600, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [animated, reduceMotion, shimmer]);

  return (
    <Animated.View
      style={[
        {
          position: "relative",
          overflow: "hidden",
          borderRadius: 14,
          borderWidth: 1,
          borderColor: palette.borderColor,
          backgroundColor: "#193653",
          shadowColor: palette.glow,
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.22,
          shadowRadius: 16,
          elevation: 2,
        },
        style,
      ]}
    >
      <LinearGradient
        pointerEvents="none"
        colors={palette.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
      />
      {children}
      <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 12, right: 12, height: 1, opacity: shimmer }}>
        <LinearGradient
          colors={["transparent", "#E7C66C", "#C9D4E2", "transparent"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ flex: 1 }}
        />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          borderRadius: 14,
          borderWidth: 1.25,
          borderColor: variant === "highlight" ? "#F0D58A" : "#A9D7F0",
          opacity: shimmer,
        }}
      />
    </Animated.View>
  );
}
