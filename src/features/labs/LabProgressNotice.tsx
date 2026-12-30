import { TriangleAlertIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export const PROGRESS_SCOPE_NOTE =
  "This site remembers completed challenges only in this browser profile. Clearing site data removes that history.";

export function ProgressMemoryWarning() {
  return (
    <Alert variant="warning">
      <TriangleAlertIcon aria-hidden="true" />
      <AlertTitle>Progress cannot be saved in this browser</AlertTitle>
      <AlertDescription>
        Browser storage may be blocked, full or unreadable. New completions
        last only until you reload or close this page. Check site storage
        permissions and available space before trying again.
      </AlertDescription>
    </Alert>
  );
}
