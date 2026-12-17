import { useOnboardingFolders } from "@desktop/hooks/queries/use-onboarding-folders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  platform: "linux",
  view: "folders",
  selection: {} as Record<string, boolean>,
  checkAll: false,
  suggestionsFailed: false,
  invalidate: vi.fn(),
  retry: vi.fn(),
  measure: vi.fn(),
  suggestions: vi.fn(),
}));

vi.mock("react", () => ({
  useMemo: (make: () => unknown) => make(),
  useState: () => [
    mock.checkAll,
    (value: boolean) => {
      mock.checkAll = value;
    },
  ],
}));
vi.mock("@desktop/hooks/queries/use-platform", () => ({
  usePlatform: () => ({ data: mock.platform }),
}));
vi.mock("@desktop/hooks/state/use-onboarding", () => ({
  useOnboarding: () => ({
    view: mock.view,
    selection: mock.selection,
    customPaths: ["/work"],
  }),
}));

type SizeResult = { data?: number; isError?: boolean };
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: mock.invalidate }),
  useQuery: (options: unknown) => {
    mock.suggestions(options);
    return {
      data: mock.suggestionsFailed
        ? undefined
        : [{ name: "Photos", path: "/photos", selected: true }],
      isError: mock.suggestionsFailed,
      refetch: mock.retry,
    };
  },
  useQueries: ({
    queries,
    combine,
  }: {
    queries: { enabled: boolean }[];
    combine: (results: SizeResult[]) => unknown;
  }) => {
    mock.measure(queries);
    return combine(
      queries.map((query, index) => {
        if (!query.enabled) return {};
        return index === 0 ? { isError: true } : { data: 400 };
      }),
    );
  },
}));

describe("onboarding folder measurements", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mock.platform = "linux";
    mock.view = "folders";
    mock.selection = {};
    mock.checkAll = false;
    mock.suggestionsFailed = false;
  });

  afterEach(() => vi.unstubAllGlobals());

  it("uses offline-capable IPC and distinguishes a missing drive from an empty folder", async () => {
    const folderSize = vi
      .fn()
      .mockRejectedValueOnce(new Error("Unable to measure folder"))
      .mockResolvedValueOnce(0);
    vi.stubGlobal("window", {
      electron: { fs: { folderSize } },
    });
    useOnboardingFolders();
    expect(mock.suggestions).toHaveBeenCalledWith(
      expect.objectContaining({ networkMode: "always" }),
    );
    const queries = mock.measure.mock.calls[0]?.[0];
    expect(queries[0].networkMode).toBe("always");
    await expect(queries[0].queryFn()).rejects.toThrow(
      "Unable to measure folder",
    );
    await expect(queries[1].queryFn()).resolves.toBe(0);
  });

  it("does not start folder scans on the welcome screen", () => {
    mock.view = "welcome";
    expect(useOnboardingFolders().isMeasuring).toBe(false);
    expect(mock.measure).toHaveBeenCalledWith([
      expect.objectContaining({ enabled: false }),
      expect.objectContaining({ enabled: false }),
    ]);
  });

  it("keeps every tile measured while selection only changes the total", () => {
    mock.selection = { "/work": false };
    const first = useOnboardingFolders();
    expect(first.sizes).toEqual({ "/photos": null, "/work": 400 });
    expect(first.summary).toMatchObject({
      bytes: 0,
      count: 1,
      hasUnavailable: true,
    });

    mock.selection = { "/photos": false, "/work": true };
    const second = useOnboardingFolders();
    expect(second.sizes).toEqual(first.sizes);
    expect(second.summary).toMatchObject({
      bytes: 400,
      count: 1,
      hasUnavailable: false,
    });
    second.retrySizes();
    expect(mock.invalidate).not.toHaveBeenCalled();
    for (const [queries] of mock.measure.mock.calls) {
      expect(queries).toEqual(
        ["/photos", "/work"].map((path) =>
          expect.objectContaining({
            queryKey: ["onboarding", "folder-size", path],
            staleTime: Number.POSITIVE_INFINITY,
            enabled: true,
          }),
        ),
      );
    }
  });

  it("keeps manually added folders available if suggestions fail", () => {
    mock.suggestionsFailed = true;
    const result = useOnboardingFolders();
    expect(result.suggestionsFailed).toBe(true);
    expect(result.selected.map((folder) => folder.path)).toEqual(["/work"]);
    result.retrySuggestions();
    expect(mock.retry).toHaveBeenCalledOnce();
  });

  it("retries rejected measurements without rescanning every selected folder", () => {
    const result = useOnboardingFolders();
    expect(result.summary).toEqual({
      count: 2,
      bytes: 400,
      isCalculating: false,
      hasUnavailable: true,
    });
    result.retrySizes();
    expect(mock.invalidate).toHaveBeenCalledExactlyOnceWith({
      queryKey: ["onboarding", "folder-size", "/photos"],
    });
  });

  it("delays macOS permission prompts until the user confirms their selection", () => {
    mock.platform = "macos";
    mock.selection = { "/photos": false };
    const result = useOnboardingFolders();
    expect(result.isMeasuring).toBe(false);
    expect(mock.measure).toHaveBeenCalledWith([
      expect.objectContaining({ enabled: false }),
      expect.objectContaining({ enabled: false }),
    ]);
    mock.view = "storage";
    expect(useOnboardingFolders().isMeasuring).toBe(true);
    expect(mock.measure).toHaveBeenLastCalledWith([
      expect.objectContaining({
        queryKey: ["onboarding", "folder-size", "/work"],
        enabled: true,
      }),
    ]);
  });

  it("lets macOS users explicitly check sizes before continuing", () => {
    mock.platform = "macos";
    mock.selection = { "/work": false };
    useOnboardingFolders().checkSizes?.();
    const result = useOnboardingFolders();
    expect(result.checkSizes).toBeUndefined();
    expect(result.isMeasuring).toBe(true);
    expect(result.sizes["/work"]).toBe(400);
    expect(result.summary.bytes).toBe(0);
  });
});
