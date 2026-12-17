import { getArchitectureFromCpu } from "@marketing/utils/architecture";
import { getPlatformFromOS, isMobileDevice } from "@marketing/utils/platform";
import { UAParser } from "ua-parser-js";

function setupLinuxOptions(cpu: string | undefined) {
  const options = document.getElementById("linux-options");
  const files = document.getElementById("linux-files");
  const architecture = options?.querySelector<HTMLSelectElement>(
    "[name=architecture]",
  );
  const extension =
    options?.querySelector<HTMLSelectElement>("[name=extension]");
  const download = options?.querySelector("a");
  const filename = options?.querySelector("output");
  if (
    !options ||
    !files ||
    !architecture ||
    !extension ||
    !download ||
    !filename
  )
    return;

  const update = () => {
    const file = files.querySelector<HTMLAnchorElement>(
      `[data-architecture="${architecture.value}"][data-extension="${extension.value}"]`,
    );
    if (!file?.dataset.downloadFile) {
      files.hidden = false;
      options.hidden = true;
      return;
    }
    download.href = file.href;
    Object.assign(download.dataset, file.dataset);
    filename.value = file.dataset.downloadFile;
    options.hidden = false;
    files.hidden = true;
  };

  architecture.value = getArchitectureFromCpu(cpu) ?? "x86_64";
  architecture.dispatchEvent(new Event("input"));
  options.addEventListener("change", update);
  update();
}

async function celebrateDownload(event: MouseEvent) {
  if (
    !(event.target instanceof Element) ||
    !event.target.closest("a[data-download-file]") ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;

  try {
    const { default: Confetti } = await import("js-confetti");
    await new Confetti().addConfetti({ confettiNumber: 100 });
  } catch (error) {
    console.warn("Could not display download animation", error);
  }
}

function setupDownload() {
  const page = document.getElementById("download-page");
  const title = page?.querySelector("h1");
  const lead = page?.querySelector(".page-lead");
  if (!page || !title || !lead) return;

  const { os, cpu } = UAParser(navigator.userAgent);
  setupLinuxOptions(cpu.architecture);
  page.addEventListener("click", celebrateDownload);

  if (isMobileDevice()) {
    const actions = document.getElementById("mobile-actions");
    if (actions) actions.hidden = false;
    title.textContent = "Get BlinkDisk for desktop";
    lead.textContent =
      "Send this link to your computer or set a reminder for tomorrow.";
    return;
  }

  const platform = getPlatformFromOS(os.name);
  const radio = page.querySelector<HTMLInputElement>(
    `input[value="${platform}"]`,
  );
  if (!radio || page.dataset.downloadStarted || page.dataset.manualSelection)
    return;
  radio.checked = true;
  if (platform !== "windows" && platform !== "macos") return;

  const link = page.querySelector<HTMLAnchorElement>(
    `a[data-platform="${platform}"]`,
  );
  const label = link?.querySelector("span");
  if (!link?.dataset.downloadFile || !label) return;

  const file = document.createElement("strong");
  file.textContent = link.dataset.downloadFile;
  const instruction =
    platform === "macos"
      ? "Drag BlinkDisk into Applications."
      : "Follow the steps in the installer.";

  title.textContent = "Download started";
  lead.replaceChildren(
    "Open ",
    file,
    " when the download finishes. ",
    instruction,
  );
  label.textContent = "Download again";
  link.click();
}

// A cross-origin download during parsing can interrupt the initial navigation.
if (document.readyState === "complete") setupDownload();
else window.addEventListener("load", setupDownload, { once: true });
