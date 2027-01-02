export type Area = { left: number; right: number; top: number; bottom: number };

const gap = 10;

const shared = (one: Area, other: Area) =>
  Math.max(0, Math.min(one.right, other.right) - Math.max(one.left, other.left)) *
  Math.max(0, Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top));

export function placeLabels(labels: HTMLElement[], things: Area[], page: Area) {
  const sizes = labels.map(({ offsetWidth, offsetHeight }) => [offsetWidth, offsetHeight] as const);
  const taken: Area[] = [];
  labels.forEach((label, index) => {
    const thing = things[index];
    const [width, height] = sizes[index]!;
    if (!thing) return;
    const across = (thing.left + thing.right - width) / 2;
    const down = (thing.top + thing.bottom - height) / 2;
    const choices = [
      [across, thing.top - gap - height],
      [across, thing.bottom + gap],
      [thing.right + gap, down],
      [thing.left - gap - width, down],
      [thing.left, thing.top - gap - height],
      [thing.right - width, thing.top - gap - height],
      [thing.left, thing.bottom + gap],
      [thing.right - width, thing.bottom + gap],
      [across, down],
    ].map(([left = 0, top = 0], order) => {
      const area = { left, top, right: left + width, bottom: top + height };
      const outside = width * height - shared(area, page);
      const onLabels = taken.reduce((sum, other) => sum + shared(area, other), 0);
      const onThings = things.reduce((sum, other) => sum + shared(area, other), 0);
      const wasHere = label.dataset.spot === String(order) ? width * height * 0.3 : 0;
      return { area, order, cost: 20 * (outside + onLabels) + onThings + order * 40 - wasHere };
    });
    const best = choices.reduce((a, b) => (b.cost < a.cost ? b : a));
    taken.push(best.area);
    label.dataset.spot = String(best.order);
    label.style.translate = `${Math.round(best.area.left)}px ${Math.round(best.area.top)}px`;
  });
}
