export default async function globalTeardown(): Promise<void> {
  console.log("\n[E2E Global Teardown] Completed test run.\n");
}
