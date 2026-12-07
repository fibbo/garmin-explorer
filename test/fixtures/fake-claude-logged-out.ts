#!/usr/bin/env node
console.log(
  JSON.stringify({
    type: "result",
    is_error: true,
    result: "Not logged in · Please run /login",
  }),
);
process.exit(1);
