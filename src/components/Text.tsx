import { createContext, use, type Ref } from "react";
import {
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from "react-native";
import { familyForWeight } from "@/theme/fonts";

/**
 * Drop-in replacements for RN `Text` / `TextInput` that apply the Geist family
 * matching each element's `fontWeight`. Import these instead of the
 * `react-native` ones everywhere in the app.
 *
 * - An explicit `fontFamily` (icon glyphs, monospace fields) is respected.
 * - Nested `<Text>` with no `fontWeight` of its own inherits the parent's family,
 *   so `<Text style={{fontWeight: "700"}}>a <Text>b</Text></Text>` stays bold.
 */

const NestedText = createContext(false);

function fontStyle(style: TextProps["style"], nested: boolean): TextStyle | null {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  if (flat.fontFamily) return null;
  if (nested && flat.fontWeight == null) return null;
  // Weight is baked into the family file. Reset fontWeight so Android doesn't
  // synthesize a second layer of bold on top.
  return { fontFamily: familyForWeight(flat.fontWeight), fontWeight: "normal" };
}

export function Text({ style, ref, ...rest }: TextProps & { ref?: Ref<RNText> }) {
  const nested = use(NestedText);
  const font = fontStyle(style, nested);
  const node = (
    <RNText
      ref={ref}
      {...rest}
      style={font ? [base.text, style, font] : nested ? style : [base.text, style]}
    />
  );
  return nested ? node : <NestedText value>{node}</NestedText>;
}

export function TextInput({ style, ref, ...rest }: TextInputProps & { ref?: Ref<RNTextInput> }) {
  const font = fontStyle(style, false);
  return <RNTextInput ref={ref} {...rest} style={font ? [base.text, style, font] : [base.text, style]} />;
}

// Allow `useRef<Text>()` / `useRef<TextInput>()` to keep compiling after the
// import swap: same name, type side.
export type Text = RNText;
export type TextInput = RNTextInput;

const base = StyleSheet.create({
  // Removes Android's extra top/bottom font padding so text sits on the grid.
  text: { includeFontPadding: false },
});
