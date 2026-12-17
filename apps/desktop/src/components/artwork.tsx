import { cn } from "@blinkdisk/utils/class";
import account from "@desktop/assets/account.webp";
import benefits from "@desktop/assets/benefits.webp";
import essentials from "@desktop/assets/essentials.webp";
import features from "@desktop/assets/features.webp";
import journey from "@desktop/assets/journey.webp";
import plans from "@desktop/assets/plans.webp";
import policies from "@desktop/assets/policies.webp";
import vaults from "@desktop/assets/vaults.webp";

const illustrations = {
  folder: [features, "left"],
  lock: [features, "center"],
  clock: [features, "right"],
  backpack: [benefits, "left"],
  send: [benefits, "center"],
  key: [benefits, "right"],
  drive: [plans, "left"],
  cloud: [plans, "right"],
  gift: [essentials, "left"],
  suitcase: [essentials, "center"],
  coins: [essentials, "right"],
  safe: [vaults, "left"],
  archive: [vaults, "center"],
  search: [vaults, "right"],
  balloon: [journey, "left"],
  shield: [journey, "center"],
  lantern: [journey, "right"],
  chalet: [account, "left"],
  devices: [account, "center"],
  mailbox: [account, "right"],
  note: [policies, "left top"],
  calendar: [policies, "47.5% top"],
  exclude: [policies, "99% top"],
  bundle: [policies, "left bottom"],
  history: [policies, "47.5% bottom"],
  team: [policies, "96.5% bottom"],
} as const;

type ArtworkProps = {
  name: keyof typeof illustrations;
  className?: string;
};

export function Artwork({ name, className }: ArtworkProps) {
  const [image, position] = illustrations[name];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block aspect-square shrink-0 bg-no-repeat",
        className,
      )}
      style={{
        backgroundImage: `url(${image})`,
        backgroundSize: image === policies ? "300% 200%" : "auto 100%",
        backgroundPosition: position,
      }}
    />
  );
}
