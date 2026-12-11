import * as Haptics from "expo-haptics";
import { AndroidHaptics } from "expo-haptics";
import { Platform } from "react-native";

/**
 * Haptic map (plan/redesign/motion.md §3). On Android this uses the device's
 * haptic engine via `performAndroidHapticsAsync`. That needs no VIBRATE
 * permission and avoids the buzzy vibrator-simulated `impactAsync`.
 *
 * Every call is fire-and-forget and silently no-ops on failure.
 */
function android(type: AndroidHaptics, fallback: () => Promise<void>) {
  const p =
    Platform.OS === "android"
      ? Haptics.performAndroidHapticsAsync(type)
      : fallback();
  p.catch(() => {});
}

export const haptics = {
  /** Chip / segment / month / picker item selected. */
  select: () => android(AndroidHaptics.Segment_Tick, Haptics.selectionAsync),
  /** Toggle switched on or off. */
  toggle: (on: boolean) =>
    android(on ? AndroidHaptics.Toggle_On : AndroidHaptics.Toggle_Off, Haptics.selectionAsync),
  /** A swipe crosses its action threshold (or crosses back). */
  threshold: () => android(AndroidHaptics.Context_Click, Haptics.selectionAsync),
  /** Save, confirm, settle up, review cleared. */
  confirm: () =>
    android(AndroidHaptics.Confirm, () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    ),
  /** Delete confirmed, validation error, rejected action. */
  reject: () =>
    android(AndroidHaptics.Reject, () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
    ),
  /** Long-press opened a menu. */
  longPress: () =>
    android(AndroidHaptics.Long_Press, () =>
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    ),
  /** A sheet snapped to a detent. */
  snap: () => android(AndroidHaptics.Gesture_End, Haptics.selectionAsync),
  /** Custom keypad key. */
  key: () => android(AndroidHaptics.Keyboard_Tap, Haptics.selectionAsync),

  /** @deprecated use `select` */ tick: () => haptics.select(),
  /** @deprecated use `confirm` */ success: () => haptics.confirm(),
  /** @deprecated use `reject` */ warning: () => haptics.reject(),
};
