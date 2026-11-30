import React from "react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { Provider } from "react-redux";

import { store } from "../../store";
import CoachPage from "./CoachPage";

// Service kéo axiosClient -> axios (ESM) mà jest của CRA không transform.
jest.mock("../../services/coachService", () => ({
  coachService: {
    getConfig: jest.fn(),
    updateConfig: jest.fn(),
    listTurns: jest.fn(),
  },
}));

const config = {
  enabled: true,
  model: null,
  defaultModel: "gemini-flash-latest",
  dailyQuestionLimit: 50,
};

const turn = {
  id: "t1",
  conversationId: "c1",
  userId: "u1",
  question: "Ai thắng trận Bạch Đằng năm 938?",
  answer: "Ngô Quyền đánh tan quân Nam Hán [1].",
  status: "no_data",
  facts: [
    { n: 1, text: "Ngô Quyền đánh bại quân Nam Hán", sources: ["Đại Việt sử ký"] },
  ],
  entities: [{ id: "ngo_quyen", type: "figure", name: "Ngô Quyền" }],
  followUps: [],
  suggestions: [],
  linkMethod: "match",
  allFacts: [
    { n: 1, text: "Ngô Quyền — nhân vật" },
    { n: 2, text: "Ngô Quyền đánh bại quân Nam Hán" },
  ],
  validationErrors: ["Năm 1000 không có trong dữ kiện"],
  model: "gemini-flash-latest",
  latencyMs: 1234,
  createdAt: "2026-09-30T03:00:00.000Z",
};

const renderPage = () =>
  render(
    <Provider store={store}>
      <CoachPage />
    </Provider>,
  );

const mocked = () => jest.requireMock("../../services/coachService").coachService;

beforeEach(() => {
  jest.clearAllMocks();
  mocked().getConfig.mockResolvedValue(config);
  mocked().updateConfig.mockImplementation(async (payload: any) => ({
    ...config,
    ...payload,
  }));
  mocked().listTurns.mockResolvedValue({
    items: [turn],
    total: 1,
    page: 1,
    limit: 20,
  });
});

/**
 * Một lỗi lúc render làm React unmount cả cây và TRẮNG toàn bộ trang admin,
 * nên trang có test render ngay từ đầu.
 */
describe("CoachPage", () => {
  it("hiện cấu hình và nhật ký, mở được chi tiết một lượt", async () => {
    renderPage();

    expect(
      await screen.findByLabelText("Số câu hỏi mỗi ngày (mỗi người)"),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Model Gemini")).not.toBeInTheDocument();
    const table = await screen.findByRole("table");
    expect(within(table).getByText("Chưa có tư liệu")).toBeInTheDocument();
    expect(screen.getByText("1.234")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Xem chi tiết"));
    expect(
      screen.getByText("Năm 1000 không có trong dữ kiện"),
    ).toBeInTheDocument();
    expect(screen.getByText(/nguồn: Đại Việt sử ký/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Xem" }));
    expect(screen.getByText("đã dẫn")).toBeInTheDocument();
    expect(screen.getByText("F2")).toBeInTheDocument();
  });

  it("lưu cấu hình không gửi model (Coach không dùng LLM)", async () => {
    renderPage();

    const limit = await screen.findByLabelText(
      "Số câu hỏi mỗi ngày (mỗi người)",
    );
    fireEvent.change(limit, { target: { value: "80" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(mocked().updateConfig).toHaveBeenCalledWith({
        enabled: true,
        dailyQuestionLimit: 80,
      }),
    );
  });

  it("hiện trạng thái rỗng khi chưa có câu hỏi", async () => {
    mocked().listTurns.mockResolvedValueOnce({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
    });
    renderPage();

    expect(
      await screen.findByText("Chưa có ai hỏi Coach câu nào."),
    ).toBeInTheDocument();
  });
});
