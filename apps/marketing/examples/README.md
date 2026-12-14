# Interactive articles in Directus

Copy blocks from the [sample story](interactive.md) into **Blog posts → Content** in Markdown source mode. Use the raw text, including the tags and fences. Put each block on its own between paragraphs. Give readers the takeaway in the surrounding text.

## Try it in a draft

1. Create a test draft with the usual post details, date, cover and alt text. Paste the sample, save, then open the website preview from Directus. Keep the preview link private.
2. Start the interview demo. Use Tab and Enter to open yesterday’s backup, pick the hour-long recording and restore a copy. Both durations should appear. Try the upload demo at 40 Mbps and check for 30 minutes.
3. Compare the small filled bar with the empty zero marker. Drag across the line chart, use the arrow keys or open **Exact values**. Change the calculator’s monthly growth to 10 GB. The year-end estimate should change from 180 to 240 GB.
4. To change the defaults for everyone, edit `monthlyGB` in Directus. Move or delete an entire demo including its tags. Save and refresh the preview. Check a narrow screen, keyboard access and the text with the demo closed. Leave the sample unpublished.
5. For a real post, publish only after approval. For changes to a live article, edit a separate content version, preview that version and promote it when approved. Editing the published main version can go live immediately. Public pages normally refresh within five minutes.

## Reusable blocks

```md
<Chart type="bar" title="Space added per backup" unit="GB">

| Backup | Added |
| --- | --- |
| First | 120 |
| Edited | 0.0004 |
| Unchanged | 0 |

</Chart>

<StorageCalculator title="Your next year of backups" initialGB="120" monthlyGB="5" />
```

- Use `bar` for comparisons or `line` for evenly spaced observations in order. Supply two plain-text column headings and 2–24 rows. Each cell, including each heading, can contain up to 80 characters. Enter nonnegative numbers with up to 12 digits on either side of the decimal point. Put the optional unit in the tag and keep it within 20 characters.
- Both calculator inputs accept 0 to 1,000,000 GB with up to three decimal places. Monthly growth means extra stored data including retained versions. The estimate adds 12 equal increases to the first backup.
- Quote attributes, limit titles to 120 characters and use `&quot;` for a quote inside a title. The preview reports invalid blocks with a line number.

## Custom demos

Paste the complete `<Demo>` block supplied by the creator. Change its title and write a short `fallback` (up to 500 characters) explaining the outcome. It stays visible even when the demo fails. Replace the fenced code to revise the interaction. Each copy belongs to its article. No uploads, new CMS fields or website releases are needed.

The default illustration is a folder. Add `illustration="clock"`, `illustration="cloud"` or `illustration="drive"` to match the story. All four illustrations come from the BlinkDisk website.

For creators, use one fenced `js` block inside the tags. Here is a minimal example.

````md
<Demo title="What can you recover?" fallback="Yesterday’s backup still contains the original.">

```js
postMessage('<button class="primary" value="yesterday">Check yesterday</button>');
onmessage = ({ data }) => {
  if (data.value === "yesterday") postMessage("<p>The original is still here.</p>");
};
```

</Demo>
````

Code runs on demand in an isolated JavaScript worker. Send a complete HTML string for each view. The [frame](../src/components/blog/demo-frame.html) accepts common text, layout, table and button elements, inline CSS, selects and range, checkbox or radio inputs. Use labels and native controls. Button clicks and control changes send `type`, `name`, `value` and, for inputs, `checked`. Keep source and each view within 64,000 characters.

Headings and controls come styled. Use `class="primary"` on the main button. For custom layouts, the CSS variables `--accent`, `--muted`, `--surface` and `--line` follow the reader’s light or dark theme.

Use fictional data. Keep demos self-contained and review the code before publication. No additional workers, network calls, DOM access from the worker, file pickers, external assets, links, event attributes or embedded scripts. Unsupported markup stops that demo. Close and reopen to restart.
