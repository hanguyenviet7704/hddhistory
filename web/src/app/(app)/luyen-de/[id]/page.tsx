import { notFound } from "next/navigation";

import { ExamRunner } from "@/components/exam/exam-runner";
import { getExamPaper } from "@/lib/actions/exam";
import { ApiError } from "@/lib/api";
import type { ExamPaper } from "@/lib/exam";

export default async function ExamPaperPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let paper: ExamPaper;
  try {
    paper = await getExamPaper(id);
  } catch (error) {
    // Id sai định dạng cũng ra 404/400 — đều là "không có đề này".
    if (error instanceof ApiError && [400, 404].includes(error.status)) {
      notFound();
    }
    throw error;
  }
  return <ExamRunner paper={paper} />;
}
