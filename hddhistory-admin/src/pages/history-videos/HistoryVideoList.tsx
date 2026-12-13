// src/pages/history-videos/HistoryVideoList.tsx
// "Dòng chảy lịch sử" — one row per episode video. The video pipeline
// (video/tools/batch.sh) writes out/history-video.json for each episode
// (chapters + captions + duration); import it here, link the course, upload the
// mp4, then publish. Linking a course lets the API fill the keypoints that the
// post-video quiz and spaced review use.
import { useCallback, useEffect, useState } from "react";
import {
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Pagination,
  Paper,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { FilmIcon, PencilIcon, TrashIcon, UploadIcon } from "lucide-react";
import { useSelector } from "react-redux";
import CloudflareFileUpload from "../../components/files/CloudflareFileUpload";
import { courseService } from "../../services/courseService";
import { historyVideoService } from "../../services/historyVideoService";
import { RootState } from "../../store";
import {
  HistoryVideoImport,
  HistoryVideoStatus,
  IHistoryVideo,
} from "../../types/interface/history-video.interface";
import { useNotification } from "../../utils/hooks/useNotification";
import { pickJsonFile } from "../../utils/jsonTransfer";
import { getTranslationValue } from "../../utils/translation";

const TAKE = 10;

interface CourseOption {
  _id: string;
  title: any;
}

const formatDuration = (sec: number) => {
  if (!sec) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
};

const isImport = (value: unknown): value is HistoryVideoImport => {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return typeof v.episode === "number" && typeof v.slug === "string";
};

const errorMessage = (error: any, fallback: string) =>
  error?.response?.data?.message ?? fallback;

export default function HistoryVideoList() {
  const lang = useSelector((state: RootState) => state.lang.code);
  const { showSuccess, showError, showInfo } = useNotification();

  const [items, setItems] = useState<IHistoryVideo[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);

  const [editing, setEditing] = useState<IHistoryVideo | null>(null);
  const [saving, setSaving] = useState(false);
  const [courseQuery, setCourseQuery] = useState("");
  const [courseOptions, setCourseOptions] = useState<CourseOption[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<CourseOption | null>(
    null,
  );
  // Chỉ gửi courseId khi admin tự đổi khoá: nếu lưu lúc khoá đã gắn chưa đọc
  // xong, gửi `null` sẽ gỡ khoá và xoá liên kết chương.
  const [courseTouched, setCourseTouched] = useState(false);
  const [courseLoading, setCourseLoading] = useState(false);
  const [deleting, setDeleting] = useState<IHistoryVideo | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await historyVideoService.getList({ page, take: TAKE });
      setItems(res.items ?? []);
      setTotalPages(Math.max(1, res.totalPages ?? 1));
    } catch (error) {
      showError(errorMessage(error, "Không tải được danh sách video"));
    } finally {
      setLoading(false);
    }
  }, [page, showError]);

  useEffect(() => {
    void load();
  }, [load]);

  // Course search for the edit dialog.
  useEffect(() => {
    if (!editing) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await courseService.getList({
          page: 1,
          take: 20,
          search: courseQuery,
          isAll: true,
        });
        if (active) setCourseOptions(res.data?.items ?? []);
      } catch {
        if (active) setCourseOptions([]);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [courseQuery, editing]);

  const findCourseByTitle = async (title?: string) => {
    if (!title) return null;
    try {
      const res = await courseService.getList({
        page: 1,
        take: 20,
        search: title,
        isAll: true,
      });
      const list: CourseOption[] = res.data?.items ?? [];
      return (
        list.find(
          (course) =>
            getTranslationValue(course.title, "vi" as any).trim() ===
            title.trim(),
        ) ?? null
      );
    } catch {
      return null;
    }
  };

  // Import one history-video.json (or an array of them). Existing episodes
  // (same episode number) are updated in place, keeping their video URL and
  // course link unless the file carries one.
  const handleImport = async () => {
    let data: unknown;
    try {
      data = await pickJsonFile();
    } catch (error: any) {
      if (error?.message !== "No file selected") {
        showError(error?.message ?? "File không hợp lệ");
      }
      return;
    }
    const rows = (Array.isArray(data) ? data : [data]).filter(isImport);
    if (!rows.length) {
      showError("File không có tập video nào (cần episode và slug)");
      return;
    }

    setImporting(true);
    let created = 0;
    let updated = 0;
    let failed = 0;
    try {
      const existing = await historyVideoService.getList({
        page: 1,
        take: 100,
      });
      const byEpisode = new Map(
        (existing.items ?? []).map((item) => [item.episode, item]),
      );
      for (const row of rows) {
        const { courseTitle, ...payload } = row;
        const current = byEpisode.get(row.episode);
        if (!payload.courseId && !current?.courseId) {
          const course = await findCourseByTitle(courseTitle);
          if (course) payload.courseId = course._id;
        }
        try {
          if (current) {
            // Keep publish state and the uploaded mp4 of an existing row.
            delete payload.status;
            if (!payload.videoUrl) delete payload.videoUrl;
            await historyVideoService.update(current._id, payload);
            updated += 1;
          } else {
            await historyVideoService.create({ ...payload, status: "draft" });
            created += 1;
          }
        } catch {
          failed += 1;
        }
      }
      const summary = `Đã nhập: ${created} mới, ${updated} cập nhật${
        failed ? `, ${failed} lỗi` : ""
      }`;
      if (failed) showError(summary);
      else showSuccess(summary);
      await load();
    } catch (error) {
      showError(errorMessage(error, "Nhập file thất bại"));
    } finally {
      setImporting(false);
    }
  };

  const openEdit = async (item: IHistoryVideo) => {
    setEditing({ ...item });
    setCourseQuery("");
    setSelectedCourse(null);
    setCourseTouched(false);
    if (item.courseId) {
      setCourseLoading(true);
      try {
        const res = await courseService.getById(item.courseId);
        const course = res.data ?? res;
        if (course?._id) setSelectedCourse(course);
      } catch {
        showInfo("Không đọc được khoá đã gắn");
      } finally {
        setCourseLoading(false);
      }
    }
  };

  const handleSave = async () => {
    if (!editing) return;
    if (editing.status === "published" && !editing.videoUrl) {
      showError("Cần tải video lên trước khi phát hành");
      return;
    }
    setSaving(true);
    try {
      const courseChanged =
        courseTouched &&
        (selectedCourse?._id ?? null) !== (editing.courseId ?? null);
      await historyVideoService.update(editing._id, {
        // A new course means new keypoints — let the API derive them again.
        ...(courseChanged
          ? { courseId: selectedCourse?._id ?? null, keypointIds: [] }
          : {}),
        videoUrl: editing.videoUrl || null,
        thumbnailUrl: editing.thumbnailUrl || null,
        status: editing.status,
      });
      showSuccess("Đã lưu");
      setEditing(null);
      await load();
    } catch (error) {
      showError(errorMessage(error, "Lưu thất bại"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await historyVideoService.remove(deleting._id);
      showSuccess("Đã xoá");
      setDeleting(null);
      await load();
    } catch (error) {
      showError(errorMessage(error, "Xoá thất bại"));
    }
  };

  return (
    <Box sx={{ p: 3 }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          mb: 2,
          gap: 2,
        }}
      >
        <Box>
          <Typography variant="h5" fontWeight={600}>
            Video lịch sử
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Loạt "Dòng chảy lịch sử": mỗi tập gắn một khoá. Nhập file
            history-video.json của tập, gắn khoá, tải mp4 lên rồi phát hành.
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={
            importing ? (
              <CircularProgress size={16} />
            ) : (
              <UploadIcon size={16} />
            )
          }
          disabled={importing}
          onClick={handleImport}
        >
          Nhập file tập
        </Button>
      </Box>

      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell width={60}>Tập</TableCell>
              <TableCell>Tên</TableCell>
              <TableCell>Thời kỳ</TableCell>
              <TableCell>Khoá</TableCell>
              <TableCell>Video</TableCell>
              <TableCell>Thời lượng</TableCell>
              <TableCell>Trạng thái</TableCell>
              <TableCell align="right" width={110} />
            </TableRow>
          </TableHead>
          <TableBody>
            {loading && !items.length ? (
              <TableRow>
                <TableCell colSpan={8} align="center" sx={{ py: 6 }}>
                  <CircularProgress size={28} />
                </TableCell>
              </TableRow>
            ) : !items.length ? (
              <TableRow>
                <TableCell colSpan={8} align="center" sx={{ py: 6 }}>
                  <FilmIcon className="mx-auto mb-2 text-gray-400" />
                  <Typography color="text.secondary">
                    Chưa có tập nào. Bấm "Nhập file tập" để thêm.
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow key={item._id} hover>
                  <TableCell>{item.episode}</TableCell>
                  <TableCell>
                    <Typography variant="body2" fontWeight={500}>
                      {getTranslationValue(item.title, lang)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {item.slug} · {item.chapters?.length ?? 0} chương
                    </Typography>
                  </TableCell>
                  <TableCell>{item.years || "—"}</TableCell>
                  <TableCell>
                    {item.courseId ? (
                      <Chip
                        size="small"
                        color="success"
                        label={`${item.keypointIds?.length ?? 0} keypoint`}
                      />
                    ) : (
                      <Chip size="small" label="Chưa gắn" />
                    )}
                  </TableCell>
                  <TableCell>
                    {item.videoUrl ? (
                      <Chip size="small" color="success" label="Đã tải" />
                    ) : (
                      <Chip size="small" color="warning" label="Thiếu mp4" />
                    )}
                  </TableCell>
                  <TableCell>{formatDuration(item.durationSec)}</TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      color={
                        item.status === "published" ? "primary" : "default"
                      }
                      label={item.status === "published" ? "Phát hành" : "Nháp"}
                    />
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title="Sửa">
                      <IconButton
                        size="small"
                        aria-label={`Sửa tập ${item.episode}`}
                        onClick={() => void openEdit(item)}
                      >
                        <PencilIcon size={16} />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Xoá">
                      <IconButton
                        size="small"
                        aria-label={`Xoá tập ${item.episode}`}
                        onClick={() => setDeleting(item)}
                      >
                        <TrashIcon size={16} />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {totalPages > 1 && (
        <Box sx={{ display: "flex", justifyContent: "center", mt: 2 }}>
          <Pagination
            count={totalPages}
            page={page}
            onChange={(_, value) => setPage(value)}
          />
        </Box>
      )}

      <Dialog
        open={!!editing}
        onClose={() => !saving && setEditing(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          Tập {editing?.episode}: {getTranslationValue(editing?.title, lang)}
        </DialogTitle>
        <DialogContent dividers>
          {editing && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <Autocomplete
                options={courseOptions}
                value={selectedCourse}
                onChange={(_, value) => {
                  setSelectedCourse(value);
                  setCourseTouched(true);
                }}
                loading={courseLoading}
                disabled={courseLoading}
                onInputChange={(_, value) => setCourseQuery(value)}
                getOptionLabel={(option) =>
                  getTranslationValue(option.title, lang)
                }
                isOptionEqualToValue={(a, b) => a._id === b._id}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Khoá học"
                    helperText="Chương i của video = bài thứ i của khoá; keypoint lấy theo bài."
                  />
                )}
              />

              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  Video (mp4)
                </Typography>
                <CloudflareFileUpload
                  initialUrl={editing.videoUrl || ""}
                  onUrlChange={(videoUrl) =>
                    setEditing((prev) => (prev ? { ...prev, videoUrl } : prev))
                  }
                  label="Tải video lên"
                  uploadPayload={{ prefix: "", folder: "history-videos" }}
                  accept="video/mp4"
                />
              </Box>

              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  Ảnh bìa (tuỳ chọn)
                </Typography>
                <CloudflareFileUpload
                  initialUrl={editing.thumbnailUrl || ""}
                  onUrlChange={(thumbnailUrl) =>
                    setEditing((prev) =>
                      prev ? { ...prev, thumbnailUrl } : prev,
                    )
                  }
                  label="Tải ảnh lên"
                  uploadPayload={{ prefix: "", folder: "history-videos" }}
                  accept="image/*"
                />
              </Box>

              <Select
                size="small"
                value={editing.status}
                onChange={(event) =>
                  setEditing((prev) =>
                    prev
                      ? {
                          ...prev,
                          status: event.target.value as HistoryVideoStatus,
                        }
                      : prev,
                  )
                }
              >
                <MenuItem value="draft">Nháp</MenuItem>
                <MenuItem value="published">Phát hành</MenuItem>
              </Select>

              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  Chương ({editing.chapters?.length ?? 0})
                </Typography>
                {(editing.chapters ?? []).map((chapter) => (
                  <Typography
                    key={chapter.index}
                    variant="body2"
                    color="text.secondary"
                  >
                    {formatDuration(chapter.startSec)} — {chapter.index}.{" "}
                    {chapter.title}
                    {chapter.keypointId ? " ✓" : ""}
                  </Typography>
                ))}
              </Box>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(null)} disabled={saving}>
            Huỷ
          </Button>
          <Button
            variant="contained"
            onClick={handleSave}
            disabled={saving || courseLoading}
          >
            {saving ? <CircularProgress size={18} /> : "Lưu"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!deleting} onClose={() => setDeleting(null)}>
        <DialogTitle>Xoá tập {deleting?.episode}?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Xoá bản ghi video (không xoá file mp4 trên R2 và không đụng tới lịch
            ôn tập đã tạo).
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleting(null)}>Huỷ</Button>
          <Button color="error" variant="contained" onClick={handleDelete}>
            Xoá
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
