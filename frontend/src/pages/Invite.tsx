import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, Link2 } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { invitesApi } from "../api/resources";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "../components/ui/button";
import { getErrorMessage } from "../utils/errors";

export function InvitePage() {
  const { token } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [message, setMessage] = useState("");
  const accept = useMutation({
    mutationFn: () => invitesApi.accept(token ?? ""),
    onSuccess: ({ project_id }) => navigate(`/app/projects/${project_id}`),
    onError: (error) => setMessage(getErrorMessage(error)),
  });
  useEffect(() => { if (user && token) accept.mutate(); }, [user, token]);
  if (!user) return <main className="invite-page"><div className="invite-card"><Link2 size={28} /><h1>{t("members.inviteTitle")}</h1><p>{t("members.signInToAccept")}</p><Button asChild><Link to={`/login?returnTo=/invite/${token}`}>{t("auth.login")}</Link></Button></div></main>;
  return <main className="invite-page"><div className="invite-card">{accept.isPending ? <p>{t("common.loading")}</p> : message ? <><h1>{t("errors.notFoundTitle")}</h1><p>{message}</p></> : <><CheckCircle2 size={38} /><h1>{t("members.inviteAccepted")}</h1></>}</div></main>;
}
