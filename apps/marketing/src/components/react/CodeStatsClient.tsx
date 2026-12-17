import { CodeStatsForm } from "@marketing/components/react/code/form";
import { CodeStatsResult } from "@marketing/components/react/code/result";
import type {
  CodeStatsFile,
  CodeStatsRepository,
} from "@marketing/components/react/code/types";
import { useState } from "react";

export default function CodeStatsClient() {
  const [repository, setRepository] = useState<CodeStatsRepository | null>(
    null,
  );
  const [files, setFiles] = useState<CodeStatsFile[]>([]);

  return (
    <div className="wrap py-page">
      {!files.length ? (
        <CodeStatsForm setFiles={setFiles} setRepository={setRepository} />
      ) : (
        <CodeStatsResult
          files={files}
          repository={repository}
          reset={() => {
            setFiles([]);
            setRepository(null);
          }}
        />
      )}
    </div>
  );
}
