import { useEffect, useState } from "react";
import { Link } from "wouter";
import { getApiUrl } from "@workspace/api-client-react";

type Props = {
  userId?: number | string | null;
  name: string;
  avatarUrl?: string | null;
  className?: string;
  showAvatar?: boolean;
};

export default function UserProfileLink({ userId, name, avatarUrl, className = "", showAvatar = true }: Props) {
  const [image, setImage] = useState<string | null>(null);
  // Bind the protected-avatar request to the active account. The token can
  // change while an avatar URL remains identical (sign-out/account switch).
  const authToken = typeof localStorage !== "undefined" ? localStorage.getItem("dallyletter_token") ?? "" : "";
  useEffect(() => {
    let active = true;
    let objectUrl: string | undefined;
    setImage(null);
    if (!avatarUrl) return () => { active = false; };
    let requestPath = avatarUrl;
    if (/^https?:\/\//i.test(avatarUrl)) {
      try {
        const parsed = new URL(avatarUrl);
        // Dallyletter media URLs are protected even when the API returned them
        // as absolute LMS4 URLs. Rebase those paths to the configured API host
        // and fetch them with the signed-in user's bearer token.
        if (parsed.pathname.startsWith("/api/")) {
          requestPath = parsed.pathname + parsed.search;
        } else {
          setImage(avatarUrl);
          return;
        }
      } catch {
        setImage(null);
        return;
      }
    }
    void fetch(getApiUrl(requestPath), { headers: authToken ? { Authorization: "Bearer " + authToken } : {}, cache: "no-store" })
      .then(response => { if (!response.ok) throw new Error("Avatar unavailable"); return response.blob(); })
      .then(blob => {
        const nextUrl = URL.createObjectURL(blob);
        if (active) { objectUrl = nextUrl; setImage(nextUrl); }
        else URL.revokeObjectURL(nextUrl);
      })
      .catch(() => { if (active) setImage(null); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [avatarUrl, userId, authToken]);
  const validProfileId = Number.isSafeInteger(Number(userId)) && Number(userId) > 0;
  const content = <>
    {showAvatar && <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-xs font-bold text-primary ring-1 ring-border">{image ? <img src={image} alt="" className="h-full w-full object-cover" loading="eager" decoding="async" onError={() => setImage(null)} /> : name.slice(0, 1).toUpperCase()}</span>}
    <span className="min-w-0 truncate">{name}</span>
  </>;
  const classNames = "inline-flex min-w-0 items-center gap-2 rounded-md " + (validProfileId ? "hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary " : "") + className;
  if (!validProfileId) return <span className={classNames}>{content}</span>;
  return <Link href={"/profile/" + Number(userId)} aria-label={"View " + name + "'s profile"} title={"View " + name + "'s profile"} className={classNames}>{content}</Link>;
}
