import { useMetaStore } from "@/store/metaStore";
import { OptionSheet } from "./OptionSheet";

interface ProfilePickerSheetProps {
  visible: boolean;
  onClose: () => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function ProfilePickerSheet({
  visible,
  onClose,
  selectedId,
  onSelect,
}: ProfilePickerSheetProps) {
  const profiles = useMetaStore((s) => s.profiles);
  return (
    <OptionSheet<string | null>
      visible={visible}
      onClose={onClose}
      title="Profile"
      selected={selectedId}
      onSelect={(id) => {
        if (id) onSelect(id);
      }}
      options={profiles.map((p) => ({
        value: p.id,
        label: p.name,
        icon: "UserCircle",
        meta: p.isDefault ? "Default" : undefined,
      }))}
    />
  );
}
