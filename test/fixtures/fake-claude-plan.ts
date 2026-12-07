#!/usr/bin/env node
const days = Array.from({ length: 35 }, (_, i) => {
  const date = new Date(Date.UTC(2026, 10, 30 + i)).toISOString().slice(0, 10);
  const sessions =
    i % 2 === 0
      ? [
          {
            id: `s${i}`,
            sport: "run",
            title: "Easy run",
            short: "40 min Z2",
            minutes: 40,
            km: 7,
            intensity: "Z2",
            warmup: "5 min walk",
            main: "30 min easy",
            cooldown: "5 min walk",
            why: "Build the base",
            status: null,
            movedTo: null,
            activityIds: [],
          },
        ]
      : [];
  return { date, sessions };
});
process.stdin.resume();
process.stdin.on("end", () => {
  console.log(
    JSON.stringify({
      type: "result",
      is_error: false,
      structured_output: {
        note: { title: "Steady base", text: "Build the base first." },
        phases: [
          {
            name: "Base",
            start: "2026-12-08",
            end: "2027-01-03",
            focus: "Easy running",
          },
        ],
        days,
      },
    }),
  );
});
