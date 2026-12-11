import { ListRow } from "./ListRow";

interface SettingsToggleRowProps {
  label: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  last?: boolean;
}

/** @deprecated use `<ListRow switchValue onSwitchChange />` */
export function SettingsToggleRow({ label, subtitle, value, onValueChange, disabled, last }: SettingsToggleRowProps) {
  return (
    <ListRow
      title={label}
      subtitle={subtitle}
      switchValue={value}
      onSwitchChange={onValueChange}
      disabled={disabled}
      last={last}
    />
  );
}
