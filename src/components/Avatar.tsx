import { StyleSheet, View } from "react-native";
import { Text } from "@/components/Text";
import { CATEGORY_PALETTE } from "@/lib/categoryPalette";
import { useTheme } from "@/theme";

/** "Rahul Sharma" → "RS", "sadiq" → "SA". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/** Stable palette hue per name, so a person keeps their colour everywhere. */
function toneFor(name: string, dark: boolean) {
  let h = 0;
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hues = CATEGORY_PALETTE.filter((p) => p.key !== "slate");
  const entry = hues[h % hues.length];
  return dark ? entry.dark : entry.light;
}

interface AvatarProps {
  name: string;
  size?: number;
  /** Greyed out (settled people). */
  muted?: boolean;
}

/** Initials in a tinted circle. */
export function Avatar({ name, size = 40, muted = false }: AvatarProps) {
  const { colors, dark } = useTheme();
  const tone = toneFor(name, dark);
  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: muted ? colors.surfaceHigh : tone.chip,
        },
      ]}
    >
      <Text
        style={{
          fontSize: Math.round(size * 0.38),
          fontWeight: "600",
          color: muted ? colors.textSecondary : tone.glyph,
        }}
      >
        {initials(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
});
