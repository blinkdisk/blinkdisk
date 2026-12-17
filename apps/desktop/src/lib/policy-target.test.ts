import {
  buildPolicyTree,
  createDraftPolicyTarget,
  parseKopiaPolicyTarget,
  policyEndpoint,
  policyTargetFromSearch,
  policyTargetId,
  policyTargetToKopiaParams,
  policyTargetToSearch,
} from "@desktop/lib/policy-target";

describe("policy target params", () => {
  it("maps global targets to no params", () => {
    expect(policyTargetToKopiaParams({ kind: "GLOBAL" })).toBeUndefined();
  });

  it("maps host, user and source targets to Kopia params", () => {
    expect(
      policyTargetToKopiaParams({ kind: "HOST", hostName: "device" }),
    ).toEqual({ host: "device" });

    expect(
      policyTargetToKopiaParams({
        kind: "USER",
        hostName: "device",
        userName: "paul",
      }),
    ).toEqual({ host: "device", userName: "paul" });

    expect(
      policyTargetToKopiaParams({
        kind: "SOURCE",
        hostName: "device",
        userName: "paul",
        path: "/Users/paul/Documents",
      }),
    ).toEqual({
      host: "device",
      userName: "paul",
      path: "/Users/paul/Documents",
    });
  });

  it("uses the same identity for drafts and sources with separate endpoints and caches", () => {
    const target = createDraftPolicyTarget({
      hostName: "device",
      userName: "paul",
      path: "/Users/paul/Documents",
    });

    const active = { ...target, kind: "SOURCE" } as const;
    expect(policyEndpoint(target)).toBe("/api/v1/policy/draft");
    expect(policyEndpoint(active)).toBe("/api/v1/policy");
    expect(policyTargetId(target)).not.toBe(policyTargetId(active));
    expect(policyTargetToKopiaParams(target)).toEqual(
      policyTargetToKopiaParams(active),
    );
    expect(policyTargetToKopiaParams(target)).toEqual({
      host: "device",
      userName: "paul",
      path: "/Users/paul/Documents",
    });
  });
});

describe("policy target parsing", () => {
  it("parses Kopia targets into explicit policy targets", () => {
    expect(parseKopiaPolicyTarget({})).toEqual({ kind: "GLOBAL" });
    expect(parseKopiaPolicyTarget({ host: "device" })).toEqual({
      kind: "HOST",
      hostName: "device",
    });
    expect(
      parseKopiaPolicyTarget({ host: "device", userName: "paul" }),
    ).toEqual({ kind: "USER", hostName: "device", userName: "paul" });
    expect(
      parseKopiaPolicyTarget({
        host: "device",
        userName: "paul",
        path: "/Users/paul/Documents",
      }),
    ).toEqual({
      kind: "SOURCE",
      hostName: "device",
      userName: "paul",
      path: "/Users/paul/Documents",
    });
  });

  it("identifies a draft only from the explicit flag", () => {
    expect(
      parseKopiaPolicyTarget(
        {
          host: "device",
          userName: "paul",
          path: "/Users/paul/Documents",
        },
        true,
      ),
    ).toEqual({
      kind: "DRAFT_SOURCE",
      hostName: "device",
      userName: "paul",
      path: "/Users/paul/Documents",
    });
  });

  it("roundtrips through route search state", () => {
    const target = {
      kind: "SOURCE" as const,
      hostName: "device",
      userName: "paul",
      path: "/Users/paul/Documents",
    };

    expect(policyTargetFromSearch(policyTargetToSearch(target))).toEqual(
      target,
    );
  });

  it("accepts legacy folder route search kinds", () => {
    expect(
      policyTargetFromSearch({
        kind: "FOLDER",
        hostName: "device",
        userName: "paul",
        policyPath: "/Users/paul/Documents",
      }),
    ).toEqual({
      kind: "SOURCE",
      hostName: "device",
      userName: "paul",
      path: "/Users/paul/Documents",
    });

    expect(
      policyTargetFromSearch({
        kind: "DRAFT_FOLDER",
        hostName: "device",
        userName: "paul",
        policyPath: "/Users/paul/Documents",
      }),
    ).toEqual({
      kind: "DRAFT_SOURCE",
      hostName: "device",
      userName: "paul",
      path: "/Users/paul/Documents",
    });
  });
});

describe("buildPolicyTree", () => {
  it("builds host, user, source and nested source nodes", () => {
    const tree = buildPolicyTree({
      policies: [
        { target: {} },
        { target: { host: "device" } },
        { target: { host: "device", userName: "paul" } },
        {
          target: {
            host: "device",
            userName: "paul",
            path: "/Users/paul/Documents/Invoices",
          },
        },
      ],
      sources: [
        {
          id: "documents",
          name: "Documents",
          source: {
            host: "device",
            userName: "paul",
            path: "/Users/paul/Documents",
          },
        },
      ],
    });

    expect(tree.hasPolicy).toBe(true);

    const host = tree.children[0];
    const user = host?.children[0];
    const source = user?.children[0];
    const child = source?.children[0];

    expect(host?.target.kind).toBe("HOST");
    expect(host?.hasPolicy).toBe(true);
    expect(user?.target.kind).toBe("USER");
    expect(user?.hasPolicy).toBe(true);
    expect(source?.label).toBe("Documents");
    expect(source?.source?.id).toBe("documents");
    expect(child?.label).toBe("Invoices");
    expect(child?.hasPolicy).toBe(true);
  });

  const draftInfo = {
    host: "device",
    userName: "paul",
    path: "/Users/paul/Documents",
  };

  it("renders a saved draft using its policy metadata without a source", () => {
    const tree = buildPolicyTree({
      policies: [
        {
          target: draftInfo,
          draft: true,
          policy: { name: "My notes", emoji: "📒", initialSourceType: "file" },
        },
      ],
      sources: [],
    });

    const host = tree.children[0];
    const user = host?.children[0];
    const draft = user?.children[0];

    expect(user?.label).toBe("paul");
    expect(draft?.label).toBe("My notes");
    expect(draft?.source).toEqual({ type: "file", emoji: "📒" });
    expect(draft?.target.kind).toBe("DRAFT_SOURCE");
    expect(policyTargetId(draft?.target || { kind: "GLOBAL" })).toBe(
      "DRAFT_SOURCE:device:paul:/Users/paul/Documents",
    );
  });

  it("marks the actual pause levels even when a parent is also paused", () => {
    const active = draftInfo;
    const tree = buildPolicyTree({
      policies: [
        { target: {}, policy: { paused: true } },
        { target: { host: "device" }, policy: { paused: true } },
        { target: active, policy: { paused: true } },
        { target: active, policy: {} },
        { target: draftInfo, draft: true, policy: { paused: true } },
      ],
      sources: [{ id: "active", source: active }],
    });
    const host = tree.children[0];
    const user = host?.children[0];
    expect(tree.pausedHere).toBe(true);
    expect(host?.pausedHere).toBe(true);
    expect(user?.pausedHere).toBeUndefined();
    expect(
      user?.children
        .filter((node) => node.pausedHere)
        .map((node) => node.source?.id),
    ).toEqual(["active"]);
  });

  it("keeps a draft and an existing source at the same path separate until discard", () => {
    const sources = [{ id: "active", name: "Existing", source: draftInfo }];
    const tree = buildPolicyTree({
      policies: [{ target: draftInfo, draft: true, policy: { name: "New" } }],
      sources,
    });
    expect(tree.children[0]?.children[0]?.children).toMatchObject([
      { label: "New", target: { kind: "DRAFT_SOURCE" } },
      {
        label: "Existing",
        target: { kind: "SOURCE" },
        source: { id: "active" },
      },
    ]);
    const after = buildPolicyTree({ policies: [], sources });
    expect(after.children[0]?.children[0]?.children).toMatchObject([
      {
        label: "Existing",
        target: { kind: "SOURCE" },
        source: { id: "active" },
      },
    ]);
  });

  it("does not imply that a child source inherits the settings of an unfinished parent draft", () => {
    const tree = buildPolicyTree({
      policies: [{ target: draftInfo, draft: true }],
      sources: [{ source: { ...draftInfo, path: `${draftInfo.path}/Notes` } }],
    });
    expect(tree.children[0]?.children[0]?.children).toMatchObject([
      { label: "Documents", children: [] },
      { label: "Notes", children: [] },
    ]);
  });
});
