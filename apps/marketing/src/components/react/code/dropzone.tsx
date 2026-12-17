import { Loader } from "@blinkdisk/ui/loader";
import { cn } from "@blinkdisk/utils/class";
import { FileIcon } from "lucide-react";
import { useDropzone } from "react-dropzone";

type CodeStatsDropzoneProps = {
  onFileChange?: (file: File) => void;
  loading?: boolean;
};

export function CodeStatsDropzone({
  onFileChange,
  loading,
}: CodeStatsDropzoneProps) {
  const { isDragActive, getRootProps, getInputProps } = useDropzone({
    accept: {
      "application/zip": [".zip"],
      "application/x-zip-compressed": [".zip"],
    },
    maxFiles: 1,
    disabled: loading,
    onDropAccepted: async (files) => {
      const file = files[0];
      if (!file) return;
      onFileChange?.(file);
    },
  });

  return (
    <div
      {...getRootProps({
        role: "button",
        "aria-label": loading ? "Reading archive…" : "Select a ZIP file",
        "aria-disabled": loading,
        "aria-busy": loading,
      })}
      className={cn(
        "flex cursor-pointer flex-col items-center gap-3 rounded-2xl border border-dashed px-3 py-10 text-center transition-colors aria-busy:cursor-progress",
        isDragActive
          ? "border-primary bg-primary/10"
          : "border-primary/40 bg-primary/5 hover:border-primary",
      )}
    >
      <input {...getInputProps()} />
      {loading ? (
        <Loader size={1.5} />
      ) : (
        <FileIcon size={30} className="text-[var(--link)]" />
      )}
      <span className="font-medium">
        {loading ? "Reading archive…" : "Drop a ZIP here or choose a file"}
      </span>
    </div>
  );
}
