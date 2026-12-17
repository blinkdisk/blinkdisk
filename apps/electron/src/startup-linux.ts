import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { app } from "electron";

// Keep the filename used by auto-launch, but honor XDG settings and the
// persistent AppImage path instead of registering its temporary mount.
export function linuxStartup() {
  const directory = join(app.getPath("appData"), "autostart");
  const file = join(directory, "blinkdisk.desktop");

  return {
    async isEnabled() {
      let entry: string;
      try {
        entry = await readFile(file, "utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
        throw error;
      }
      return (
        /^Exec=.+/m.test(entry) &&
        !/^(?:Hidden=true|X-GNOME-Autostart-enabled=false)\s*$/im.test(entry)
      );
    },
    async enable() {
      const executable = process.env.APPIMAGE || process.execPath;
      if (!executable.startsWith("/") || /[=\r\n]/.test(executable))
        throw new Error("Invalid startup executable");
      const quoted = executable
        .replace(/(["`$\\])/g, "\\$1")
        .replaceAll("\\", "\\\\")
        .replaceAll("%", "%%");
      const entry = [
        "[Desktop Entry]",
        "Type=Application",
        "Name=BlinkDisk",
        `Exec="${quoted}" --hidden`,
        "StartupNotify=false",
        "Terminal=false",
        "",
      ].join("\n");
      await mkdir(directory, { recursive: true });
      await writeFile(file, entry);
    },
    disable: () => rm(file, { force: true }),
  };
}
