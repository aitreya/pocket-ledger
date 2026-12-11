import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { formatWhen } from "@/lib/date";
import { FieldRow } from "./FieldRow";
import { ListRow } from "./ListRow";

interface DateTimeFieldProps {
  value: number;
  onChange: (ts: number) => void;
  /** Row label (defaults to "When"). */
  label?: string;
  /** Render as a grouped `ListRow` (inside a ListGroup) instead of a FieldRow. */
  row?: boolean;
  last?: boolean;
}

/** "When" row: Android's native date dialog, then the time dialog. */
export function DateTimeField({ value, onChange, label = "When", row, last }: DateTimeFieldProps) {
  const open = () => {
    DateTimePickerAndroid.open({
      value: new Date(value),
      mode: "date",
      onChange: (e, d) => {
        if (e.type !== "set" || !d) return;
        DateTimePickerAndroid.open({
          value: d,
          mode: "time",
          is24Hour: false,
          onChange: (e2, t) => {
            if (e2.type !== "set" || !t) return;
            const combined = new Date(d);
            combined.setHours(t.getHours(), t.getMinutes(), 0, 0);
            onChange(combined.getTime());
          },
        });
      },
    });
  };

  if (row) {
    return (
      <ListRow
        icon="CalendarBlank"
        title={label}
        value={formatWhen(value)}
        chevron
        onPress={open}
        last={last}
      />
    );
  }
  return <FieldRow label={label} value={formatWhen(value)} onPress={open} />;
}
