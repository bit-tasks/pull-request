import * as core from "@actions/core";
import { DefaultArtifactClient } from "@actions/artifact";
import { context } from "@actions/github";
import run from "./scripts/pull-request";
import { bitLaneRegex } from "./scripts/bit-lanes";

async function uploadBitLog() {
  try {
    const { getExecOutput } = await import("@actions/exec");
    const output = await getExecOutput("bit", ["globals", "--json"], { silent: true });
    const globals = JSON.parse(output.stdout);
    const logFile = globals["Log file"];
    if (!logFile) return;
    const fs = await import("fs");
    if (!fs.existsSync(logFile)) return;
    const path = await import("path");
    const artifact = new DefaultArtifactClient();
    await artifact.uploadArtifact(
      "bit-debug-log-pull-request",
      [logFile],
      path.dirname(logFile),
      { retentionDays: 5 }
    );
    core.info(`Uploaded Bit log: ${logFile}`);
  } catch (e) {
    core.warning(`Failed to upload Bit log: ${(e as Error).message}`);
  }
}

const shouldUploadLog = core.getInput("upload-bit-log") === "true";

async function main() {
  const githubToken = process.env.GITHUB_TOKEN;
  const wsDir: string = core.getInput("ws-dir") || process.env.WSDIR || "./";
  const build: boolean = core.getInput("build") === "true" ? true : false;
  const strict: boolean = core.getInput("strict") === "true" ? true : false;
  const versionLabels: boolean = core.getInput("version-labels") === "true" ? true : false;
  const versionLabelsColors = {
    major: core.getInput("version-labels-color-major"),
    minor: core.getInput("version-labels-color-minor"),
    patch: core.getInput("version-labels-color-patch")
  };

  const args = process.env.LOG ? [`--log=${process.env.LOG}`] : [];
  const prNumber = context?.payload?.pull_request?.number;
  const branchName = context?.payload?.pull_request?.head?.ref;
  const { owner, repo } = context?.repo;

  if (!githubToken) {
    throw new Error("GitHub token not found");
  }

  if (!prNumber) {
    throw new Error("Pull Request number is not found");
  }

  const isBitLane = bitLaneRegex.test(branchName);

  let laneName: string;

  if (isBitLane) {
    laneName = branchName;
  } else {
    laneName = `pr-${prNumber?.toString()}`;
  }

  await run(githubToken, repo, owner, prNumber, laneName, wsDir, args, build, strict, versionLabels, versionLabelsColors);
}

main()
  .catch((error) => core.setFailed((error as Error).message))
  .finally(async () => {
    if (shouldUploadLog) await uploadBitLog();
  });
