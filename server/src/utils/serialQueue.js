// Runs async jobs one at a time, so two agents saving at once cannot
// interleave read-modify-write operations on the sheet.
export function createSerialQueue() {
  let tail = Promise.resolve();
  return function enqueue(job) {
    const run = tail.then(job, job);
    tail = run.catch(() => {});
    return run;
  };
}
