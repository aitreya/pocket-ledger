import type { Tag } from "@/types";
import { OptionSheet } from "./OptionSheet";

interface TagPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  tags: Tag[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Label for the "no tag filter" choice (e.g. "All tags"). */
  noneLabel?: string;
}

export function TagPickerSheet({
  visible,
  onClose,
  tags,
  selectedId,
  onSelect,
  noneLabel = "All tags",
}: TagPickerSheetProps) {
  return (
    <OptionSheet<string | null>
      visible={visible}
      onClose={onClose}
      title="Tag"
      selected={selectedId}
      onSelect={onSelect}
      options={[
        { value: null, label: noneLabel, icon: "MinusCircle" },
        ...tags.map((t) => ({ value: t.id, label: t.name, icon: "Hash" })),
      ]}
      emptyText={tags.length === 0 ? "No tags yet. Add one when editing a transaction." : undefined}
    />
  );
}
