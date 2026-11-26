"use client";

import { Plus } from "lucide-react";
import { SelectItem } from "@/components/ui/select";

/**
 * "+ New client" as the first option of a client <Select>, so a form never
 * dead-ends on "No clients yet — add one first". Pair with <ClientFormDialog>
 * and select the saved client in its onSaved.
 */
export const NEW_CLIENT_VALUE = "__new_client__";

export function NewClientSelectItem() {
  return (
    <SelectItem value={NEW_CLIENT_VALUE} textValue="New client">
      <span className="inline-flex items-center gap-2 font-medium text-primary">
        <Plus className="h-4 w-4" aria-hidden /> New client
      </span>
    </SelectItem>
  );
}
