#!/usr/bin/env node
let stdin = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (stdin += chunk));
process.stdin.on("end", () => {
  console.log(
    JSON.stringify({
      type: "result",
      is_error: false,
      structured_output: {
        argv: process.argv.slice(2),
        stdin,
        cwd: process.cwd(),
      },
    }),
  );
});
