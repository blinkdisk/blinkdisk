function calendarDate(date: Date) {
  return date.toISOString().replace(/[-:]|\.\d+/g, "");
}

export function downloadReminder(url: string) {
  const now = new Date();
  const start = new Date(now);
  start.setDate(start.getDate() + 1);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const title = "Download BlinkDisk on my computer";
  const description = `Get the desktop app at ${url}`;

  const google = new URL("https://calendar.google.com/calendar/render");
  google.search = new URLSearchParams({
    action: "TEMPLATE",
    dates: `${calendarDate(start)}/${calendarDate(end)}`,
    text: title,
    details: description,
  }).toString();

  const outlook = new URL(
    "https://outlook.live.com/calendar/0/deeplink/compose",
  );
  outlook.search = new URLSearchParams({
    startdt: start.toISOString(),
    enddt: end.toISOString(),
    subject: title,
    body: description,
  }).toString();

  const event = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//BlinkDisk//Download Reminder//EN",
    "BEGIN:VEVENT",
    `UID:${now.getTime()}@blinkdisk.com`,
    `DTSTAMP:${calendarDate(now)}`,
    `URL:${url}`,
    `DTSTART:${calendarDate(start)}`,
    `DTEND:${calendarDate(end)}`,
    `SUMMARY:${title}`,
    `DESCRIPTION:${description}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");

  return {
    google: google.href,
    outlook: outlook.href,
    calendar: `data:text/calendar;charset=utf-8,${encodeURIComponent(event)}`,
  };
}
