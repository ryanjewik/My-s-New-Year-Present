export interface Upload {
  key: number;
  file: File;
  /** The small copy, once it's made. The original would use too much memory in a long list. */
  preview: string | null;
  status: "waiting" | "adding" | "added" | "failed";
  /** 0 to 1 */
  progress: number;
  note: string;
  /** False when trying again wouldn't help */
  canRetry: boolean;
}

/** How a whole batch is going. Big photos count for more, so the bar moves evenly. */
export function overall(uploads: Pick<Upload, "status" | "progress">[], sizeOf: (index: number) => number) {
  const count = (status: Upload["status"]) => uploads.filter((upload) => upload.status === status).length;
  const [added, failed] = [count("added"), count("failed")];
  const total = uploads.reduce((sum, _upload, i) => sum + sizeOf(i), 0);
  const done = uploads.reduce((sum, upload, i) => sum + sizeOf(i) * (upload.status === "failed" ? 1 : upload.progress), 0);
  return { total: uploads.length, added, failed, busy: added + failed < uploads.length, progress: total ? done / total : 0 };
}
