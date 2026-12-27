import { ShieldAlert } from "lucide-react";

export function PersonalInfoWarning() {
  return (
    <div
      role="note"
      className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-200 bg-amber-50 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-900/20 dark:text-amber-200"
    >
      <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
      <p>
        <strong>Do not enter information that identifies anyone.</strong> Leave out names, Social
        Security numbers, birth dates, street addresses, phone numbers, email addresses, and
        insurance or medical record numbers. Clifton does not need them.
      </p>
    </div>
  );
}

/** Short reminder for next to free-text fields. */
export function PersonalInfoHint() {
  return (
    <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
      Do not include names, Social Security numbers, birth dates, contact details, or ID numbers.
    </p>
  );
}
