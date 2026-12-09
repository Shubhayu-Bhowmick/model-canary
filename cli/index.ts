#!/usr/bin/env node
import { config } from "dotenv";
import { Command } from "commander";

config({ path: ".env.local" });

const program = new Command();

program
  .name("canary")
  .description("A regression test suite for hosted LLMs")
  .version("0.1.0");

/*
 * Four phases, one command each, with durable storage between them. Only
 * `run` spends provider quota, which is why `score` can be re-run over the
 * whole history for free when a scorer changes.
 */

program
  .command("run")
  .description("Call every target k times per case and store the raw responses")
  .option("--provider <name>", "override the provider for every target")
  .option("--dry-run", "walk the plan without calling anything")
  .option("--record", "save each response as a replay fixture for CI")
  .action(async (opts) => {
    const { run } = await import("./run");
    await run({
      providerOverride: opts.provider,
      dryRun: opts.dryRun,
      record: opts.record,
    });
  });

program
  .command("score")
  .description("Score stored samples. Pure: no network, no API key needed")
  .option("--run <id>", "run id, or 'latest'", "latest")
  .action(async (opts) => {
    const { score } = await import("./score");
    await score({ run: opts.run });
  });

program
  .command("analyze")
  .description("Test each series against its baseline and open drift events")
  .option("--run <id>", "run id, or 'latest'", "latest")
  .action(async (opts) => {
    const { analyze } = await import("./analyze");
    await analyze({ run: opts.run });
  });

program
  .command("suppress")
  .description("Silence an open drift event without marking it resolved")
  .option("--event <id>", "event id to suppress")
  .option("--list", "list open events and exit")
  .action(async (opts) => {
    const { suppress } = await import("./suppress");
    await suppress({ event: opts.event, list: opts.list });
  });

program
  .command("models")
  .description("List the models a provider will serve this key")
  .requiredOption("--provider <name>", "groq, gemini, cerebras or mistral")
  .option("--filter <text>", "only ids containing this text")
  .action(async (opts) => {
    const { models } = await import("./models");
    await models({ provider: opts.provider, filter: opts.filter });
  });

program.parseAsync().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
