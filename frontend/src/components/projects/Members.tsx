import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "../../utils/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { read, write } from "../../api/resources";
import type { Member, Page, Project, ProjectInvite } from "../../types";
import { invitesApi } from "../../api/resources";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { ConfirmDialog } from "../ui/confirm-dialog";
import { Loading, Failure, Pagination } from "../ui/feedback";
import { getErrorMessage } from "../../utils/errors";
import { formatDate } from "../../utils/dates";

export function Members({ project }: { project: Project }) {
  const { t, i18n } = useTranslation();
  const cache = useQueryClient();
  const [remove, setRemove] = useState<Member>();
  const [page, setPage] = useState(1);
  const [inviteLink, setInviteLink] = useState("");
  const schema = z.object({
    email: z.email(t("validation.emailInvalid")),
    role: z.enum(["MEMBER", "ADMIN"]),
  });
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: "", role: "MEMBER" as "MEMBER" | "ADMIN" },
  });
  const result = useQuery({
    queryKey: ["member-page", project.id, page],
    queryFn: () =>
      read<Page<Member>>(`/projects/${project.id}/members`, {
        page,
        page_size: 20,
      }),
  });
  const mutation = useMutation({
    mutationFn: ({
      method,
      id,
      body,
    }: {
      method: "post" | "patch" | "delete";
      id?: number;
      body?: unknown;
    }) =>
      write(
        method,
        `/projects/${project.id}/members${id ? `/${id}` : ""}`,
        body,
      ),
    onSuccess: async () => {
      reset();
      setRemove(undefined);
      await cache.invalidateQueries();
      toast.success(t("notifications.changesSaved"));
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });
  const invites = useQuery({ queryKey: ["invites", project.id], queryFn: () => invitesApi.list(project.id), enabled: project.role !== "MEMBER" });
  const inviteMutation = useMutation({
    mutationFn: (body: { email: string; role: "MEMBER" | "ADMIN" }) => invitesApi.create(project.id, body),
    onSuccess: async (invite) => {
      setInviteLink(`${window.location.origin}/invite/${invite.token}`);
      reset();
      await cache.invalidateQueries({ queryKey: ["invites", project.id] });
      toast.success(t("members.inviteCreated"));
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });
  return (
    <section className="panel">
      <h2>{t("members.title")}</h2>
      <p className="muted">{t("members.permissionsHint")}</p>
      {project.role !== "MEMBER" && (
        <form
          className="member-form"
          onSubmit={handleSubmit((body) =>
            inviteMutation.mutate(body),
          )}
        >
          <Input
            {...register("email")}
            type="email"
            aria-label={t("common.email")}
            placeholder={t("auth.emailPlaceholder")}
          />
          <select
            {...register("role")}
            aria-label={t("members.role")}
            disabled={project.role !== "OWNER"}
          >
            <option value="MEMBER">{t("role.MEMBER")}</option>
            {project.role === "OWNER" && (
              <option value="ADMIN">{t("role.ADMIN")}</option>
            )}
          </select>
          <Button type="submit" loading={mutation.isPending}>
            {t("members.invite")}
          </Button>
          {errors.email && <p role="alert">{errors.email.message}</p>}
        </form>
      )}
      {inviteLink && <div className="invite-link-card"><strong>{t("members.shareInvite")}</strong><code>{inviteLink}</code><Button variant="outline" onClick={() => void navigator.clipboard?.writeText(inviteLink)}>{t("common.copy")}</Button></div>}
      {invites.data?.items?.length ? <div className="pending-invites"><h3>{t("members.pendingInvites")}</h3>{invites.data.items.map((invite: ProjectInvite) => <div className="invite-row" key={invite.id}><span>{invite.email}</span><small>{t(`role.${invite.role}`)}</small><Button variant="ghost" onClick={() => void invitesApi.revoke(project.id, invite.id).then(() => cache.invalidateQueries({ queryKey: ["invites", project.id] }))}>{t("common.revoke")}</Button></div>)}</div> : null}
      {result.isPending ? (
        <Loading />
      ) : result.isError ? (
        <Failure error={result.error} retry={() => void result.refetch()} />
      ) : (
        <>
          {result.data.items.map((member) => (
            <div className="member-row" key={member.user_id}>
              <span className="avatar">
                {member.username.slice(0, 2).toUpperCase()}
              </span>
              <div className="member-info">
                <strong>{member.username}</strong>
                <small>{member.email}</small>
                <small>
                  {t("members.joinedAt")}:{" "}
                  {formatDate(member.joined_at, i18n.language)}
                </small>
              </div>
              <div className="member-actions">
                {member.role !== "OWNER" && project.role === "OWNER" ? (
                  <select
                    aria-label={`${t("members.changeRole")}: ${member.username}`}
                    value={member.role}
                    disabled={mutation.isPending}
                    onChange={(e) =>
                      mutation.mutate({
                        method: "patch",
                        id: member.user_id,
                        body: { role: e.target.value },
                      })
                    }
                  >
                    <option value="MEMBER">{t("role.MEMBER")}</option>
                    <option value="ADMIN">{t("role.ADMIN")}</option>
                  </select>
                ) : (
                  <span className="role-badge">{t(`role.${member.role}`)}</span>
                )}
                {member.role !== "OWNER" &&
                  (project.role === "OWNER" ||
                    (project.role === "ADMIN" && member.role === "MEMBER")) && (
                    <Button variant="ghost" onClick={() => setRemove(member)}>
                      {t("common.remove")}
                    </Button>
                  )}
              </div>
            </div>
          ))}
          <Pagination
            page={page}
            total={result.data.total}
            size={20}
            setPage={setPage}
          />
        </>
      )}
      <ConfirmDialog
        open={!!remove}
        onOpenChange={(v) => {
          if (!v) setRemove(undefined);
        }}
        title={t("members.removeTitle")}
        description={t("members.removeDescription", { name: remove?.username })}
        pending={mutation.isPending}
        onConfirm={() =>
          mutation.mutate({ method: "delete", id: remove!.user_id })
        }
      />
    </section>
  );
}
