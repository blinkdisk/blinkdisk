export const faqs = [
  {
    question: "Is BlinkDisk free to use?",
    answer:
      "Yes. The desktop app is free and open source. Bring your own storage and there’s no BlinkDisk subscription. If you’d like us to manage storage for you, CloudBlink offers optional paid plans.",
  },
  {
    question: "Will it work on my computer?",
    answer:
      "BlinkDisk runs on 64-bit Windows 10 and 11, macOS Big Sur and later, and Linux. It supports both Intel and Apple silicon Macs. Linux users can choose AppImage, deb, or rpm packages.",
  },
  {
    question: "How do I make my first backup?",
    answer:
      "Install BlinkDisk and pick the folders you want to protect. Choose where to store your backups, set an encryption password, and start your first backup. Keep the password somewhere safe. You’ll need it to restore your files.",
  },
  {
    question: "Can BlinkDisk read my files?",
    answer:
      "No. BlinkDisk encrypts your files on your device before sending them to storage. Even when you use CloudBlink, we can’t read the contents of your backups.",
  },
  {
    question: "How is a backup different from file sync?",
    answer:
      "Sync keeps changes consistent across devices, including deletions. BlinkDisk keeps snapshots of your folders over time, so you can go back to a saved version from before a file was changed or deleted.",
  },
  {
    question: "How long can I recover a deleted file?",
    answer:
      "You can restore a file as long as a backup still contains it. By default, BlinkDisk keeps the 10 most recent backups plus selected older versions. You can change how many versions to keep in your vault’s backup policies. If you’re trying CloudBlink, choose a plan before the trial ends to keep your cloud backups.",
  },
  {
    question: "Does each backup take up the same amount of space?",
    answer:
      "Usually much less. BlinkDisk recognizes data that’s already in your backup and reuses it. This is called deduplication. If you change just a few files, only the new data needs to be stored.",
  },
  {
    question: "What if my computer crashes or gets stolen?",
    answer:
      "If your backups are on a separate drive or in the cloud, install BlinkDisk on your new computer, reconnect your storage, and unlock it with your encryption password. Then choose the files or folders you want to restore.",
  },
];

export function getFaqStructuredData(questions = faqs) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: questions.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}
