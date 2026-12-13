I meant to save a five-minute highlight. Instead, I saved it over the only hour of my grandmother telling me about her first job.

## Get the hour back

The clip was still worth keeping. I opened yesterday’s backup and restored the full recording into a separate folder. Here’s what that looked like.

<Demo title="Find the original interview" fallback="Choose yesterday’s backup, check that Interview.wav runs for an hour, then restore a copy. Today's five-minute edit stays where it is.">

```js
function waveform(length) {
  const bars = Array.from({ length: 60 }, (_, i) =>
    `<i style="flex:1;background:var(--accent);border-radius:1rem;height:${20 + 70 * Math.abs(Math.sin(i * 3.8) * Math.cos(i * .15))}%;opacity:${i < length ? 1 : .15}"></i>`
  );
  return `<div aria-hidden="true" style="display:flex;align-items:center;gap:2px;height:3.5rem;margin-bottom:.75rem">${bars.join("")}</div>`;
}
const screens = {
  today: `<p><strong>Today</strong> · Family recordings</p>
    <p>Interview.wav · 05:00</p>${waveform(5)}
    <button value="yesterday">Open yesterday’s backup</button>`,
  yesterday: `<p><strong>Yesterday</strong> · Choose a recording</p>
    <div style="display:grid;gap:.5rem">
      <button value="original">Interview.wav · 60:00</button>
      <button value="notes">Voice memo.wav · 01:20</button>
    </div>`,
  notes: `<p>That’s a short voice memo. Look for the hour-long interview.</p>
    <button value="yesterday">Back to recordings</button>`,
  original: `<p><strong>Interview.wav</strong> · 60:00</p>${waveform(60)}
    <p>Save a copy in the Recovered folder to keep both versions.</p>
    <button value="done">Restore a copy</button>`,
  done: `<p><strong style="color:var(--accent)">Your hour is back.</strong></p>
    <p>Recovered / Interview.wav · 60:00<br>Family / Interview.wav · 05:00</p>
    <button value="today">Start again</button>`
};
onmessage = ({ data }) => postMessage(screens[data.value]);
postMessage(screens.today);
```

</Demo>

## What did a second copy cost?

Here are some made-up measurements. Notice how the tiny edit still added a little data, while leaving the files alone added none.

<Chart type="bar" title="Space added by each backup" unit="GB">

| Backup | Added |
| --- | --- |
| First recording | 1.2 |
| Short edit | 0.0004 |
| No changes | 0 |

</Chart>

A month of family videos can take much more space. In this example I started with 120 GB, then added 5 GB each month.

<Chart type="line" title="Total storage over six months" unit="GB">

| When | Storage |
| --- | --- |
| Start | 120 |
| Month 1 | 125 |
| Month 2 | 130 |
| Month 3 | 135 |
| Month 4 | 140 |
| Month 5 | 145 |
| Month 6 | 150 |

</Chart>

<StorageCalculator title="How much space will you need?" initialGB="120" monthlyGB="5" />

## How long would the upload take?

At a steady 20 Mbps, sending 9 GB takes an hour. Double the speed and you halve the time. Real connections slow down, so allow a little extra time.

<Demo title="Try a different upload speed" fallback="Uploading 9 GB takes about 2 hours at 10 Mbps, 1 hour at 20 Mbps or 30 minutes at 40 Mbps.">

```js
function show(speed) {
  const minutes = 1200 / speed;
  postMessage(`<label>Upload speed
    <select>${[10,20,40].map(n =>
      `<option value="${n}" ${speed === n ? "selected" : ""}>${n} Mbps</option>`
    ).join("")}</select></label>
    <p style="margin-top:1rem"><strong>${minutes} minutes</strong> for 9 GB</p>
    <meter style="width:100%" min="0" max="120" value="${minutes}" aria-label="Upload time in minutes"></meter>`);
}
onmessage = ({data}) => show(Number(data.value));
show(20);
```

</Demo>

I now keep the original and the edit. More importantly, I know how to get both back.
