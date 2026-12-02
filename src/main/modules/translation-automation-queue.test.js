import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  enqueueRunningTranslationWork,
  runTranslationAutomationForIpc,
} from "./translation-automation.js";

const mocks = vi.hoisted(() => ({
  getConfig: vi.fn(),
  client: { get: vi.fn(), post: vi.fn() },
  download: vi.fn(),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("electron", () => ({
  app: { getPath: () => "test-data" },
  webContents: { getAllWebContents: () => [] },
}));
vi.mock("fs", () => ({
  default: {
    promises: {
      readFile: vi.fn().mockRejectedValue(new Error("ENOENT")),
      mkdir: vi.fn().mockResolvedValue(undefined),
      writeFile: vi.fn().mockResolvedValue(undefined),
      rename: vi.fn().mockResolvedValue(undefined),
    },
  },
}));
vi.mock("./config.js", () => ({
  getConfig: mocks.getConfig,
  getDataDir: () => "test-data",
  saveConfig: vi.fn(),
}));
vi.mock("./httpClient.js", () => ({
  getAsmrClient: () => mocks.client,
  requestAutomationHeartbeat: vi.fn(),
}));
vi.mock("../utils/logger.js", () => ({ createLogSender: () => mocks.logger }));
vi.mock("../domains/asmr/credential-store.js", () => ({
  getAsmrToken: () => "fixture-token",
  getAutomationHeartbeatSecret: () => "",
}));
vi.mock("../utils/telegram-login.js", () => ({
  requireConnectedTelegramClient: vi.fn(),
}));
vi.mock("./tg-recent-activity.js", () => ({ scanAndSaveRecentActivity: vi.fn() }));
vi.mock("./asmr-audio-downloader.js", () => ({
  runAsmrAudioDownloader: mocks.download,
}));

const existingWork = { id: 111111, source_id: "RJ111111", tags: ["剧情"] };
const allowedWork = { id: 222222, source_id: "RJ222222", tags: ["剧情"] };
const excludedWork = {
  id: 1523197,
  source_id: "RJ01523197",
  tags: [{ name: "性转换（TS）" }],
};
const queueResponse = (...works) => ({ status: 200, data: { works } });

describe("translation automation queue exclusions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mocks.getConfig.mockReturnValue({
      asmr: { translationQueuePlaylistId: "test-queue" },
      translationAutomation: {
        excludeTags: ["性转换（TS)"],
        maxWorksPerCycle: 1,
      },
    });
    mocks.client.post.mockResolvedValue({ status: 200 });
    mocks.download.mockImplementation(async ({ inputText }) => ({
      success: true,
      processedItems: inputText.split("\n").map((workCode) => ({
        workCode,
        status: "manual",
        reason: "test fixture",
      })),
    }));
  });

  afterEach(() => {
    mocks.logger.info.mockReset();
    vi.useRealTimers();
  });

  it("rejects an excluded work during a run and sends the allowed work to download", async () => {
    mocks.client.get
      .mockResolvedValueOnce(queueResponse(existingWork))
      .mockResolvedValueOnce(queueResponse());
    const admissions = [];
    mocks.logger.info.mockImplementation((message) => {
      if (message.includes("下载 worker 已启动")) {
        admissions.push(enqueueRunningTranslationWork(excludedWork, "test"));
        admissions.push(enqueueRunningTranslationWork(allowedWork, "test"));
      }
    });

    const run = runTranslationAutomationForIpc();
    await vi.runAllTimersAsync();
    await expect(run).resolves.toMatchObject({ success: true });

    expect(admissions).toEqual([false, true]);
    expect(mocks.download.mock.calls.map(([args]) => args.inputText)).toEqual([
      existingWork.source_id,
      allowedWork.source_id,
    ]);
    expect(mocks.client.post).not.toHaveBeenCalled();
  });

  it("skips excluded works appearing during queue readback before applying the run limit", async () => {
    mocks.client.get
      .mockResolvedValueOnce(queueResponse())
      .mockResolvedValueOnce(queueResponse(allowedWork))
      .mockResolvedValueOnce(queueResponse(excludedWork, allowedWork));

    const run = runTranslationAutomationForIpc();
    await vi.runAllTimersAsync();
    await expect(run).resolves.toMatchObject({ success: true, queued: 1 });

    expect(mocks.download.mock.calls.map(([args]) => args.inputText)).toEqual([
      allowedWork.source_id,
    ]);
  });
});
