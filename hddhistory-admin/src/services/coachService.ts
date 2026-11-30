import {
  CoachAdminTurnPage,
  CoachAdminTurnQuery,
  CoachAdminTurnView,
  CoachConfigUpdate,
  CoachConfigView,
} from "../types/interface/coach.interface";
import { unwrapApi } from "../utils/unwrapApi";
import axiosClient from "./axiosClient";

const list = <T>(value: T[] | null | undefined): T[] =>
  Array.isArray(value) ? value : [];

/**
 * Mảng thiếu thì thành mảng rỗng: một `undefined.map()` trong render làm trắng
 * cả trang admin (xem `unwrapApi`), và một lượt cũ/lỗi dở không đáng thế.
 */
const normalizeTurn = (turn: CoachAdminTurnView): CoachAdminTurnView => ({
  ...turn,
  question: turn.question ?? "",
  answer: turn.answer ?? "",
  facts: list(turn.facts).map((fact) => ({
    ...fact,
    sources: list(fact.sources),
  })),
  entities: list(turn.entities),
  followUps: list(turn.followUps),
  suggestions: list(turn.suggestions),
  allFacts: list(turn.allFacts),
  validationErrors: list(turn.validationErrors),
  model: turn.model ?? null,
  latencyMs: turn.latencyMs ?? 0,
});

/** Admin half of the Coach lịch sử API (`/coach/admin/*`). */
export const coachService = {
  async getConfig(): Promise<CoachConfigView> {
    const res = await axiosClient.get("/coach/admin/config");
    return unwrapApi<CoachConfigView>(res.data);
  },

  async updateConfig(payload: CoachConfigUpdate): Promise<CoachConfigView> {
    const res = await axiosClient.put("/coach/admin/config", payload);
    return unwrapApi<CoachConfigView>(res.data);
  },

  /** Question log, server-paginated. */
  async listTurns(params: CoachAdminTurnQuery): Promise<CoachAdminTurnPage> {
    const res = await axiosClient.get("/coach/admin/turns", { params });
    const page = unwrapApi<CoachAdminTurnPage>(res.data);
    return {
      items: list(page?.items).map(normalizeTurn),
      total: page?.total ?? 0,
      page: page?.page ?? params.page ?? 1,
      limit: page?.limit ?? params.limit ?? 20,
    };
  },
};
