export function parseGB(text: string) {
  if (!/^(?:\d+(?:\.\d{1,3})?|\.\d{1,3})$/.test(text)) return null;
  const amount = Number(text);
  return amount <= 1_000_000 ? amount : null;
}

const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });

export function projection(initial: number, monthly: number) {
  const start = Math.round(initial * 1000);
  const added = Math.round(monthly * 1000);
  const total = start + 12 * added;
  const points = [0, 3, 6, 9, 12].map((month) => {
    const size = start + month * added;
    return {
      label: month ? `Month ${month}` : "Today",
      value: format.format(size / 1000),
      fraction: total ? size / total : 0,
    };
  });
  return { points, total: format.format(total / 1000) };
}
