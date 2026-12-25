export function createRandom(seed) {
  let state = Number.parseInt(String(seed).slice(0, 8), 16) >>> 0;
  if (!state) state = 2654435761;
  return () => { state = (1664525 * state + 1013904223) >>> 0; return state / 4294967296; };
}

export function simulateForecast(probabilities, seed, count = 5000) {
  const entries = Object.entries(probabilities).filter(([, value]) => Number.isFinite(Number(value)) && Number(value) >= 0);
  const total = entries.reduce((sum, [, value]) => sum + Number(value), 0);
  if (!entries.length || total <= 0) throw new Error("Simulation requires a non-empty normalized probability map.");
  const random = createRandom(seed); const counts = Object.fromEntries(entries.map(([name]) => [name, 0]));
  for (let iteration = 0; iteration < count; iteration += 1) {
    let draw = random() * total; let selected = entries.at(-1)[0];
    for (const [name, value] of entries) { draw -= Number(value); if (draw <= 0) { selected = name; break; } }
    counts[selected] += 1;
  }
  return { count, counts, distribution: Object.fromEntries(entries.map(([name]) => [name, counts[name] / count])) };
}

export function simulateSensitivity(probabilities, seed, count = 5000) {
  const names = Object.keys(probabilities); const base = names.map((name) => Number(probabilities[name]));
  const results = [];
  for (const shift of [-0.05, 0.05]) {
    const adjusted = base.map((value, index) => Math.max(0.001, value + (index === 0 ? shift : -shift / Math.max(1, names.length - 1))));
    const total = adjusted.reduce((sum, value) => sum + value, 0);
    results.push({ shift, simulation: simulateForecast(Object.fromEntries(names.map((name, index) => [name, adjusted[index] / total])), `${seed}${shift}`, count) });
  }
  const baseName = names.reduce((best, name) => Number(probabilities[name]) > Number(probabilities[best]) ? name : best, names[0]);
  return { base_favourite: baseName, sensitivity: results, favourite_changes: results.filter((entry) => Object.entries(entry.simulation.distribution).sort((a, b) => b[1] - a[1])[0][0] !== baseName).map((entry) => entry.shift) };
}
