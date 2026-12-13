import React, { useCallback, useEffect, useState } from "react";
import { Alert, CircularProgress, Drawer, IconButton } from "@mui/material";

import { knowledgeGraphService } from "../../services/knowledgeGraphService";
import {
  KgAdminMeta,
  KgEntityProfile,
  KgRelatedEntity,
} from "../../types/interface/knowledgeGraph.interface";
import { apiErrorMessage } from "../coach/coachLabels";
import KnowledgeGraphEditForm from "./KnowledgeGraphEditForm";
import KnowledgeGraphRelations from "./KnowledgeGraphRelations";
import { TYPE_LABELS } from "./knowledgeGraphLabels";

interface Props {
  entityId: string | null;
  meta: KgAdminMeta | null;
  onClose: () => void;
  onChanged: () => void;
  onOpen: (id: string) => void;
}

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({
  title,
  children,
}) => (
  <div>
    <h3 className="mb-2 text-sm font-semibold text-slate-800">{title}</h3>
    {children}
  </div>
);

const KnowledgeGraphDrawer: React.FC<Props> = ({
  entityId,
  meta,
  onClose,
  onChanged,
  onOpen,
}) => {
  const [profile, setProfile] = useState<KgEntityProfile | null>(null);
  const [related, setRelated] = useState<KgRelatedEntity[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    (id: string, isCancelled: () => boolean = () => false) => {
      setLoading(true);
      setError(null);
      return Promise.all([
        knowledgeGraphService.getProfile(id),
        knowledgeGraphService.getRelated(id).catch(() => []),
      ])
        .then(([p, r]) => {
          if (isCancelled()) return;
          setProfile(p);
          setRelated(r);
        })
        .catch((err) => {
          if (!isCancelled()) setError(apiErrorMessage(err, "Không tải được hồ sơ"));
        })
        .finally(() => !isCancelled() && setLoading(false));
    },
    [],
  );

  useEffect(() => {
    if (!entityId) return;
    let cancelled = false;
    setProfile(null);
    load(entityId, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [entityId, load]);

  /** Sau khi thêm/xoá quan hệ: tải lại hồ sơ đang mở và danh sách ở trang. */
  const reload = () => {
    if (entityId) load(entityId);
    onChanged();
  };

  return (
    <Drawer anchor="right" open={!!entityId} onClose={onClose}>
      <div className="w-[min(640px,100vw)] space-y-5 p-5">
        <div className="flex items-start justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            {profile?.name ?? "Thực thể"}
          </h2>
          <IconButton size="small" onClick={onClose}>✕</IconButton>
        </div>
        {loading && <CircularProgress size={28} />}
        {error && <Alert severity="error">{error}</Alert>}
        {profile && (
          <>
            <p className="text-sm text-slate-500">
              {TYPE_LABELS[profile.type] ?? profile.type} · {profile.id}
              {profile.period ? ` · ${profile.period.name}` : ""}
            </p>
            <Section title="Thông tin">
              <KnowledgeGraphEditForm
                key={JSON.stringify([profile.id, profile.name, profile.type, profile.period?.id,
                  profile.description, profile.date, profile.note, profile.aliases,
                  profile.sources.map((s) => s.id)])}
                profile={profile}
                meta={meta}
                onSaved={(p) => {
                  setProfile(p);
                  onChanged();
                }}
              />
            </Section>
            <Section title={`Quan hệ (${profile.outgoing.length + profile.incoming.length})`}>
              <KnowledgeGraphRelations profile={profile} meta={meta}
                onChanged={reload} onOpen={onOpen} />
            </Section>
            <Section title={`Thực thể liên quan (${related.length})`}>
              <ul className="space-y-1 text-sm">
                {related.map((r) => (
                  <li key={r.id}>
                    <button className="text-blue-600 hover:underline cursor-pointer"
                      onClick={() => onOpen(r.id)}>{r.name}</button>{" "}
                    <span className="text-slate-500">
                      ({TYPE_LABELS[r.type] ?? r.type}, {r.hops} bước)
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
            <Section title={`Nguồn (${profile.sources.length})`}>
              <ul className="list-disc pl-5 text-sm">
                {profile.sources.map((s) => <li key={s.id}>{s.title}</li>)}
              </ul>
            </Section>
          </>
        )}
      </div>
    </Drawer>
  );
};

export default KnowledgeGraphDrawer;
