import {
  HistoryVideoListResponse,
  HistoryVideoPayload,
  HistoryVideoStatus,
  IHistoryVideo,
} from "../types/interface/history-video.interface";
import axiosClient from "./axiosClient";

// Every API response is wrapped as { statusCode, message, data } — unwrap here.
export const historyVideoService = {
  async getList(params: {
    page: number;
    take: number;
    search?: string;
    status?: HistoryVideoStatus;
  }) {
    const res = await axiosClient.get<{ data: HistoryVideoListResponse }>(
      "/history-videos/admin",
      { params },
    );
    return res.data.data;
  },

  async getById(id: string) {
    const res = await axiosClient.get<{ data: IHistoryVideo }>(
      `/history-videos/admin/${id}`,
    );
    return res.data.data;
  },

  async create(payload: HistoryVideoPayload) {
    const res = await axiosClient.post<{ data: IHistoryVideo }>(
      "/history-videos",
      payload,
    );
    return res.data.data;
  },

  async update(id: string, payload: HistoryVideoPayload) {
    const res = await axiosClient.patch<{ data: IHistoryVideo }>(
      `/history-videos/${id}`,
      payload,
    );
    return res.data.data;
  },

  async remove(id: string) {
    return axiosClient.delete(`/history-videos/${id}`);
  },
};
