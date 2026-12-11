import { accountDisplayName, accountTypeLabel } from "@/lib/account";
import type { Account } from "@/types";
import { OptionSheet } from "./OptionSheet";

interface AccountPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  accounts: Account[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Label for the "no account" choice (e.g. "None" or "All accounts"). */
  noneLabel?: string;
}

export function AccountPickerSheet({
  visible,
  onClose,
  accounts,
  selectedId,
  onSelect,
  noneLabel = "None",
}: AccountPickerSheetProps) {
  return (
    <OptionSheet<string | null>
      visible={visible}
      onClose={onClose}
      title="Account"
      selected={selectedId}
      onSelect={onSelect}
      options={[
        { value: null, label: noneLabel, icon: "MinusCircle" },
        ...accounts.map((a) => ({
          value: a.id,
          label: accountDisplayName(a),
          description: accountTypeLabel(a.type) || undefined,
          icon: "CreditCard",
        })),
      ]}
      emptyText={
        accounts.length === 0
          ? "No accounts yet. They appear from bank SMS, or add one in Settings."
          : undefined
      }
    />
  );
}
