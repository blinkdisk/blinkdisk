I meant to save a five-minute highlight. Instead, I saved it over the only hour of my grandmother telling me about her first job.

## Get the hour back

The clip was still worth keeping. I opened yesterday’s backup and restored the full recording into a separate folder. Here’s what that looked like.

<Demo illustration="clock" title="Find the original interview" fallback="Choose yesterday’s backup and restore the hour-long Interview.wav as a copy. Today’s five-minute edit stays safe.">

```js
const style = `<style>
  .row { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.3rem .6rem }
  .file { font-size:1.2rem; font-weight:700; letter-spacing:-.035em }
  .time { font-size:.9rem; font-weight:700; font-variant-numeric:tabular-nums; color:var(--accent) }
  .wave { display:flex; align-items:center; gap:2px; height:4rem; margin:.8rem 0 1rem }
  .wave i { flex:1; border-radius:1rem; background:var(--accent); opacity:.17 }
  .wave i.played { opacity:1 }
  .folder { font-size:.875rem; font-weight:600; color:var(--muted); margin:0 0 .2rem }
  .files { display:grid; gap:.6rem; margin-top:1rem }
  .files .row { padding:.85rem 1rem; background:var(--surface); border-radius:.8rem }
  .success { color:light-dark(#127347,#79e3ab) }
  @media (max-width:22rem) {
    .wave { gap:1px }
    button { width:100% }
  }
</style>`;
function audio(folder, minutes) {
  const bars = Array.from({ length: 60 }, (_, i) =>
    `<i class="${i < minutes ? "played" : ""}" style="height:${12 + 86 * Math.abs(Math.sin(i * 3.8) * Math.cos(i * .15))}%"></i>`
  );
  return `<p class="folder">${folder}</p>
    <div class="row"><span class="file">Interview.wav</span>
      <span class="time">${minutes === 5 ? "05" : "60"}:00</span></div>
    <div class="wave" aria-hidden="true">${bars.join("")}</div>`;
}
const screens = {
  today: `${audio("Today · Family recordings", 5)}
    <button class="primary" value="yesterday">Open yesterday’s backup</button>`,
  yesterday: `<p class="folder">Yesterday · Family recordings</p>
    <h2>Which recording do you need?</h2>
    <div class="files">
      <button class="row" value="original">Interview.wav <span class="time">60:00</span></button>
      <button class="row" value="notes">Voice memo.wav <span class="time">01:20</span></button>
    </div>`,
  notes: `<p>That’s a short voice memo. Look for the hour-long interview.</p>
    <button value="yesterday">Back to recordings</button>`,
  original: `${audio("Yesterday · Family recordings", 60)}
    <p>Save a copy in the <strong>Recovered</strong> folder to keep both versions.</p>
    <button class="primary" value="done">Restore a copy</button>`,
  done: `<h2 class="success">✓ Your hour is back.</h2>
    <div class="files">
      <div class="row"><strong>Recovered / Interview.wav</strong> <span class="time">60:00</span></div>
      <div class="row"><strong>Family / Interview.wav</strong> <span class="time">05:00</span></div>
    </div>
    <button style="margin-top:1rem" value="today">Start again</button>`
};
onmessage = ({ data }) => postMessage(style + screens[data.value]);
postMessage(style + screens.today);
```

</Demo>

## What did a second copy cost?

In this example, a small edit took a little space. An unchanged file took none.

<Chart type="bar" title="Space added by each backup" unit="GB">

| Backup | Added |
| --- | --- |
| First recording | 1.2 |
| Short edit | 0.0004 |
| No changes | 0 |

</Chart>

I started with 120 GB. Holiday videos added 9 GB in month three, but monthly growth averaged 5 GB.

<Chart type="line" title="Total storage over six months" unit="GB">

| When | Storage |
| --- | --- |
| Start | 120 |
| Month 1 | 125 |
| Month 2 | 127 |
| Month 3 | 136 |
| Month 4 | 138 |
| Month 5 | 145 |
| Month 6 | 150 |

</Chart>

<StorageCalculator title="How much space will you need?" initialGB="120" monthlyGB="5" />

## How long would the upload take?

At a steady 20 Mbps, sending 9 GB takes an hour. Double the speed and you halve the time. Real connections slow down, so allow a little extra time.

<Demo illustration="cloud" title="Try a different upload speed" fallback="Uploading 9 GB takes about 2 hours at 10 Mbps, 1 hour at 20 Mbps or 30 minutes at 40 Mbps.">

```js
function show(speed) {
  const minutes = 1200 / speed;
  postMessage(`<style>
    label { display:flex; flex-wrap:wrap; gap:.5rem; justify-content:space-between; align-items:center; font-weight:600 }
    .track { height:.8rem; margin:1.3rem 0 .6rem; background:color-mix(in srgb,var(--accent) 15%,transparent); border-radius:1rem }
    .fill { height:100%; border-radius:inherit; background:linear-gradient(90deg,#6459e7,#9e94ff) }
    .scale { display:flex; justify-content:space-between; color:var(--muted); font-weight:500; font-size:.85rem }
    output { display:block; font-size:clamp(1.7rem,8vw,2.5rem); font-weight:750; letter-spacing:-.05em; color:var(--accent) }
    p { margin:1.25rem 0 0; color:var(--muted); font-weight:600; font-size:.95rem }
  </style>
  <label>Upload speed
    <select>${[10,20,40].map(n =>
      `<option value="${n}" ${speed === n ? "selected" : ""}>${n} Mbps</option>`
    ).join("")}</select></label>
    <p>Time to upload 9 GB</p>
    <output>${minutes} minutes</output>
    <div class="track" aria-hidden="true"><div class="fill" style="width:${minutes / 120 * 100}%"></div></div>
    <div class="scale" aria-hidden="true"><span>0</span><span>1 hour</span><span>2 hours</span></div>`);
}
onmessage = ({data}) => show(Number(data.value));
show(20);
```

</Demo>

I now keep the original and the edit. More importantly, I know how to get both back.
