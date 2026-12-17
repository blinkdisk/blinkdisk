import { SUBSCRIPTION_PLANS } from "@blinkdisk/constants/plans";
import { TRIAL_DAYS, TRIAL_STORAGE } from "@blinkdisk/constants/space";

export const trialStorage = `${TRIAL_STORAGE / 1_000_000_000} GB`;

export const cloudPlans = SUBSCRIPTION_PLANS.map(({ storageGB, prices }) => {
  const monthly = prices.find((price) => price.period === "MONTHLY");
  const yearly = prices.find((price) => price.period === "YEARLY");
  if (!monthly || !yearly) {
    throw new Error(`Missing CloudBlink pricing for ${storageGB} GB`);
  }

  return {
    storage: storageGB >= 1000 ? `${storageGB / 1000} TB` : `${storageGB} GB`,
    monthly: monthly.amount,
    yearly: yearly.amount,
    currency: monthly.currency,
    equivalent: Number((yearly.amount / 12).toFixed(2)),
    savings: monthly.amount * 12 - yearly.amount,
    photos: ((storageGB * 1000) / 4).toLocaleString("en-US"),
  };
});

export const cloudFaqs = [
  {
    question: "Can I keep using my external drive?",
    answer:
      "Yes. Create a separate CloudBlink vault in BlinkDisk and add the folders you want to back up online. Your existing backups stay on your drive. You can keep using both, with a different schedule for each.",
  },
  {
    question: "How do I start the free trial?",
    answer: `Choose CloudBlink when you set up BlinkDisk, or select Create vault if you already use the app. Sign in and set an encryption password. Your ${TRIAL_DAYS} days start when you create your first CloudBlink vault. You get ${trialStorage} without entering a credit card.`,
  },
  {
    question: "What happens when the trial ends?",
    answer:
      "We’ll email you reminders during the last week. To keep your cloud backups, choose a paid plan in BlinkDisk before the trial ends. Otherwise, your CloudBlink backups are deleted when the trial expires. You won’t be charged, and your original files and backups on other storage stay where they are.",
  },
  {
    question: "Can anyone at BlinkDisk see my files?",
    answer:
      "No. BlinkDisk encrypts your files on your computer before uploading them. Only your encryption password unlocks the backup. We can’t reset that password, so save it somewhere you can access even if you lose your computer.",
  },
  {
    question: "How much storage do I need?",
    answer:
      "Start with the total size of the folders you want to back up and leave room for changes. BlinkDisk reuses data it’s already backed up, so saving another version of a folder usually takes much less space than the first backup. You can check your storage usage in the app.",
  },
  {
    question: "How is this different from a synced folder?",
    answer:
      "Sync can spread an accidental change or deletion to your other devices. BlinkDisk saves copies over time. You can open an earlier backup in CloudBlink and restore a single file or a whole folder.",
  },
  {
    question: "Can I change or cancel my plan?",
    answer:
      "Yes. Open CloudBlink in the BlinkDisk sidebar to change plans or open the billing portal to cancel. A canceled subscription stays active until the end of the billing period. Restore any files you need before then.",
  },
];
