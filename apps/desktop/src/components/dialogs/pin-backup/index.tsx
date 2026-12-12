import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { Input } from "@blinkdisk/ui/input";
import { PinBadge } from "@desktop/components/backups/pin-badge";
import { useEditBackup } from "@desktop/hooks/mutations/core/use-edit-backup";
import { usePinBackupDialog } from "@desktop/hooks/state/use-pin-backup-dialog";
import { PlusIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

export function PinBackupDialog() {
  const { t } = useAppTranslation("backup.pinDialog");
  const { isOpen, setIsOpen, options } = usePinBackupDialog();
  const [newPin, setNewPin] = useState("");
  const [pins, setPins] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);

  const { mutate, isPending } = useEditBackup({
    onSuccess: () => setIsOpen(false),
  });

  useEffect(() => {
    if (isOpen && options) {
      setPins(options.currentPins);
      setNewPin("");
    }
  }, [isOpen, options]);

  function addPin() {
    const trimmed = newPin.trim();
    if (!trimmed) return;
    if (pins.includes(trimmed)) {
      toast.error(t("duplicate"));
      input.current?.select();
      return;
    }

    setPins((previous) => [...previous, trimmed]);
    setNewPin("");
    input.current?.focus();
  }

  function save() {
    if (!options) return;

    const current = options.currentPins;
    const trimmed = newPin.trim();
    const next = trimmed && !pins.includes(trimmed) ? [...pins, trimmed] : pins;
    const addPins = next.filter((pin) => !current.includes(pin));
    const removePins = current.filter((pin) => !next.includes(pin));

    if (!addPins.length && !removePins.length) {
      setIsOpen(false);
      return;
    }

    mutate({
      backupId: options.backupId,
      addPins: addPins.length ? addPins : undefined,
      removePins: removePins.length ? removePins : undefined,
    });
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="ph-no-capture ph-mask w-112">
        <DialogHeader className="pr-5">
          <DialogTitle>
            {t(options?.currentPins.length ? "manage" : "title")}
          </DialogTitle>
          <DialogDescription className="leading-relaxed">
            {t("description")}
          </DialogDescription>
        </DialogHeader>
        <fieldset disabled={isPending} className="mt-5 min-w-0 space-y-3">
          <div className="flex items-center gap-2">
            <Input
              ref={input}
              value={newPin}
              aria-label={t("label")}
              className="ph-no-capture ph-mask"
              onChange={(event) => setNewPin(event.target.value)}
              placeholder={t("placeholder")}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  addPin();
                }
              }}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={addPin}
              disabled={!newPin.trim()}
            >
              <PlusIcon />
              {t("add")}
            </Button>
          </div>
          {pins.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {pins.map((pin) => (
                <PinBadge
                  key={pin}
                  pin={pin}
                  onRemove={() => setPins(pins.filter((item) => item !== pin))}
                />
              ))}
            </div>
          )}
        </fieldset>
        <DialogFooter className="mt-6">
          <Button className="w-full" onClick={save} loading={isPending}>
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
