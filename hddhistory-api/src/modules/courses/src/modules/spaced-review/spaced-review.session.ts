/**
 * Một phiên "Ôn tập hôm nay" ~3 phút: tối đa 10 câu đến hạn sớm nhất
 * (bằng ngân sách cũ 5 keypoint × 2 câu × ~18 s = 180 s).
 */
export const MAX_QUESTIONS_PER_SESSION = 10;

/** Ước lượng thời gian một câu, để app báo "khoảng N phút". */
export const SECONDS_PER_QUESTION = 18;

/**
 * Số dòng đến hạn đọc lên mỗi lần — rộng hơn phiên để còn chỗ gác những câu
 * không còn nội dung mà vẫn đủ 10 câu.
 */
export const DUE_WINDOW = 40;
