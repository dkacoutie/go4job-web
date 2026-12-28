import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { JobRadarBrand } from "./components/PublicHeader";
import { JOBRADAR_SOCIALS } from "./lib/jobradarSocials";
import { SocialIcon } from "./components/SocialIcon";
import "./AppNav.css";
import { fetchIsAdminUser } from "./lib/adminAccess";
import { useSession } from "./lib/useSession";
import { supabase } from "./lib/supabaseClient";
import { afficherNumero } from "./lib/telephone";
import {
  fetchUnreadNotificationCount,
  formatNotificationBadge,
  JOBRADAR_NOTIFICATIONS_CHANGED_EVENT,
  syncInstalledAppBadge,
} from "./lib/jobradarNotifications";

type MenuKey = "jobradar" | "account" | null;
type NavItem = { label: string; path: string; badge?: string };

export default function AppNav() {
  const navigate = useNavigate();
  const loc = useLocation();

  const { session, loading } = useSession();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [hasPartnerAccount, setHasPartnerAccount] = useState(false);
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);

  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const jobWrapRef = useRef<HTMLDivElement | null>(null);
  const accWrapRef = useRef<HTMLDivElement | null>(null);

  const jobMenuRef = useRef<HTMLDivElement | null>(null);
  const accMenuRef = useRef<HTMLDivElement | null>(null);

  const isActive = (path: string) => {
    if (path === "/") return loc.pathname === "/";
    return loc.pathname === path || loc.pathname.startsWith(path + "/");
  };

  const accountActive = useMemo(
    () =>
      loc.pathname.startsWith("/me") ||
      loc.pathname.startsWith("/profile") ||
      loc.pathname.startsWith("/jobradar/digests") ||
      loc.pathname.startsWith("/jobradar/notifications"),
    [loc.pathname]
  );
  const adminActive = useMemo(() => loc.pathname.startsWith("/admin"), [loc.pathname]);

  const userLabel = useMemo(() => {
    const u = session?.user;
    if (!u) return "";
    const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
    const fullName =
      (typeof meta.full_name === "string" && meta.full_name.trim()) ||
      (typeof meta.name === "string" && meta.name.trim()) ||
      "";
    return fullName || u.email || afficherNumero(u.phone) || "Compte";
  }, [session]);

  const jobradarItems = useMemo(
    () => [
      { label: "Mes offres", path: "/jobradar/feed" },
      { label: "Mes alertes", path: "/jobradar/alerts" },
      { label: "Mes candidatures", path: "/jobradar/applications" },
    ],
    []
  );

  const accountItems = useMemo(
    () =>
      [
        { label: "Mon profil", path: "/profile" },
        { label: "Mon CV", path: "/me/cv" },
        { label: "Alertes reçues par e-mail", path: "/jobradar/digests" },
        {
          label: "Notifications",
          path: "/jobradar/notifications",
          badge: formatNotificationBadge(notificationUnreadCount),
        },
        { label: "Mon pass", path: "/me/subscription" },
        ...(hasPartnerAccount ? [{ label: "Espace partenaire", path: "/me/partner" }] : []),
      ] as NavItem[],
    [hasPartnerAccount, notificationUnreadCount]
  );

  const adminItems = useMemo(
    () => [
      { label: "Health", path: "/admin/health" },
      { label: "Sources", path: "/admin/sources" },
      { label: "Partenaires", path: "/admin/partners" },
      { label: "Avis", path: "/admin/testimonials" },
    ],
    []
  );

  const closeMenus = () => {
    setOpenMenu(null);
    setMobileNavOpen(false);
  };

  const refreshNotificationCount = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId) {
      setNotificationUnreadCount(0);
      return;
    }

    const result = await fetchUnreadNotificationCount(userId);
    if (!result.error) {
      setNotificationUnreadCount(result.data);
    }
  }, [session?.user?.id]);

  const focusFirstItem = (key: Exclude<MenuKey, null>) => {
    const menu = key === "jobradar" ? jobMenuRef.current : accMenuRef.current;
    if (!menu) return;
    requestAnimationFrame(() => {
      const first = menu.querySelector<HTMLButtonElement>('button[data-menuitem="true"]');
      first?.focus();
    });
  };

  const toggleMenu = (key: Exclude<MenuKey, null>) => {
    setOpenMenu((prev) => {
      const next = prev === key ? null : key;
      if (next) {
        setMobileNavOpen(false);
        focusFirstItem(next);
      }
      return next;
    });
  };

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setOpenMenu(null);
      setMobileNavOpen(false);
    });

    return () => {
      cancelAnimationFrame(frame);
    };
  }, [loc.pathname]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (!session?.user?.id) {
        if (!cancelled) {
          setIsAdmin(false);
          setHasPartnerAccount(false);
        }
        return;
      }

      const [isAdminUser, partnerRes] = await Promise.all([
        fetchIsAdminUser(),
        supabase.from("partner_accounts").select("id").eq("user_id", session.user.id).eq("status", "active").maybeSingle(),
      ]);

      if (cancelled) return;

      setIsAdmin(isAdminUser);
      setHasPartnerAccount(!partnerRes.error && !!partnerRes.data?.id);
    })();

    return () => {
      cancelled = true;
    };
  }, [session?.user?.id]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const userId = session?.user?.id;
      if (!userId) {
        if (!cancelled) setNotificationUnreadCount(0);
        return;
      }

      const result = await fetchUnreadNotificationCount(userId);
      if (!cancelled && !result.error) {
        setNotificationUnreadCount(result.data);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [session?.user?.id, loc.pathname]);

  useEffect(() => {
    const onChanged = () => {
      void refreshNotificationCount();
    };

    window.addEventListener(JOBRADAR_NOTIFICATIONS_CHANGED_EVENT, onChanged);
    return () => {
      window.removeEventListener(JOBRADAR_NOTIFICATIONS_CHANGED_EVENT, onChanged);
    };
  }, [refreshNotificationCount]);

  useEffect(() => {
    void syncInstalledAppBadge(notificationUnreadCount);
  }, [notificationUnreadCount]);

  useEffect(() => {
    if (!openMenu && !mobileNavOpen) return;

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (!openMenu) return;

      const target = e.target as Node | null;
      if (!target) return;

      const wrap = openMenu === "jobradar" ? jobWrapRef.current : accWrapRef.current;
      if (wrap && !wrap.contains(target)) closeMenus();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenus();
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown, { passive: true });
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown as EventListener);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu, mobileNavOpen]);

  const onNavigate = (path: string) => {
    closeMenus();
    navigate(path);
  };

  const renderMenuItem = (it: NavItem) => (
    <button
      key={it.path}
      type="button"
      role="menuitem"
      data-menuitem="true"
      className={"appnav__menuItem " + (isActive(it.path) ? "is-active" : "")}
      onClick={() => onNavigate(it.path)}
    >
      <span className="appnav__itemLabel">{it.label}</span>
      {it.badge && <span className="appnav__badge">{it.badge}</span>}
    </button>
  );

  const renderMobileItem = (it: NavItem) => (
    <button
      key={it.path}
      type="button"
      className={"appnav__mobileItem " + (isActive(it.path) ? "is-active" : "")}
      onClick={() => onNavigate(it.path)}
    >
      <span className="appnav__itemLabel">{it.label}</span>
      {it.badge && <span className="appnav__badge">{it.badge}</span>}
    </button>
  );

  const notificationAriaLabel =
    notificationUnreadCount > 0
      ? `${notificationUnreadCount} notification${notificationUnreadCount > 1 ? "s" : ""} non lue${notificationUnreadCount > 1 ? "s" : ""}`
      : "Notifications";

  const renderNotificationButton = (className = "") => (
    <button
      type="button"
      className={
        `appnav__iconBtn${className ? ` ${className}` : ""} ` +
        (isActive("/jobradar/notifications") ? "is-active" : "")
      }
      onClick={() => onNavigate("/jobradar/notifications")}
      aria-label={notificationAriaLabel}
      title="Notifications"
    >
      <svg className="appnav__bellIcon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
        <path
          d="M12 3a6 6 0 0 0-6 6v3.2c0 .6-.2 1.2-.6 1.7L4 15.7V17h16v-1.3l-1.4-1.8c-.4-.5-.6-1.1-.6-1.7V9a6 6 0 0 0-6-6Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path d="M9.5 19.5a2.5 2.5 0 0 0 5 0" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      </svg>
      {notificationUnreadCount > 0 && (
        <span className="appnav__floatingBadge">{formatNotificationBadge(notificationUnreadCount)}</span>
      )}
    </button>
  );

  const onSignOut = async () => {
    if (isSigningOut) return;

    setIsSigningOut(true);
    try {
      const { error: localErr } = await supabase.auth.signOut({ scope: "local" });

      if (localErr) {
        console.warn("[signOut local] error:", localErr);

        try {
          localStorage.removeItem("go4job.auth");
        } catch {
          // ignore
        }
      }

      const { error: globalErr } = await supabase.auth.signOut();
      if (globalErr) console.warn("[signOut global] error:", globalErr);
    } catch (e) {
      console.warn("[signOut] exception:", e);

      try {
        localStorage.removeItem("go4job.auth");
      } catch {
        // ignore
      }
    } finally {
      closeMenus();
      setIsSigningOut(false);
      navigate("/auth", { replace: true, state: { from: "/jobradar/feed" } });
    }
  };

  const isMenuOpen = openMenu !== null || mobileNavOpen;

  return (
    <div className={`appnav${isMenuOpen ? " appnav--menuOpen" : ""}`}>
      {isMenuOpen && (
        <button type="button" className="appnav__backdrop" aria-label="Fermer le menu" onClick={closeMenus} />
      )}

      <button className="appnav__brand" onClick={() => navigate("/")} type="button" aria-label="JobRadar, retour à mon accueil">
        <JobRadarBrand subtitle={false} />
      </button>

      {!loading && session && renderNotificationButton("appnav__mobileNotificationBtn")}

      {!loading && session && (
        <button
          type="button"
          className={`appnav__mobileToggle${mobileNavOpen ? " is-active" : ""}`}
          aria-expanded={mobileNavOpen}
          aria-controls="appnav-mobile-panel"
          aria-label={mobileNavOpen ? "Fermer la navigation" : "Ouvrir la navigation"}
          onClick={() => {
            setOpenMenu(null);
            setMobileNavOpen((prev) => !prev);
          }}
        >
          <span className="appnav__mobileToggleIcon" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span className="appnav__mobileToggleLabel">Menu</span>
        </button>
      )}

      {session && (
        <nav className="appnav__links" aria-label="Navigation">
          <button type="button" className={"appnav__btn " + (isActive("/") ? "is-active" : "")} onClick={() => onNavigate("/")}>
            Accueil
          </button>

          {jobradarItems.map((it) => (
            <button
              key={it.path}
              type="button"
              className={"appnav__btn " + (isActive(it.path) ? "is-active" : "")}
              onClick={() => onNavigate(it.path)}
            >
              {it.label}
            </button>
          ))}

          {isAdmin && (
            <button
              type="button"
              className={"appnav__btn " + (adminActive ? "is-active" : "")}
              onClick={() => onNavigate("/admin/health")}
            >
              Admin
            </button>
          )}

          {renderNotificationButton()}
        </nav>
      )}

      <div className={`appnav__right${!session ? " appnav__right--public" : ""}`} aria-label="Compte">
        {!loading && session && (
          <div className="appnav__menuWrap" ref={accWrapRef}>
            <button
              type="button"
              className={"appnav__btn appnav__menuBtn " + (accountActive ? "is-active" : "")}
              aria-haspopup="menu"
              aria-expanded={openMenu === "account"}
              onClick={() => toggleMenu("account")}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  if (openMenu !== "account") setOpenMenu("account");
                  focusFirstItem("account");
                }
              }}
              title={userLabel}
            >
              <span className="appnav__userDot" aria-hidden="true" />
              <span className="appnav__menuLabel">{userLabel}</span>
              <span className="appnav__chev" aria-hidden="true" />
            </button>

            {openMenu === "account" && (
              <div className="appnav__menu appnav__menu--right" role="menu" ref={accMenuRef} aria-label="Menu Compte">
                {accountItems.map(renderMenuItem)}

                <div className="appnav__menuDivider" role="separator" />

                <button
                  type="button"
                  role="menuitem"
                  data-menuitem="true"
                  className="appnav__menuItem appnav__menuItem--danger"
                  onClick={onSignOut}
                  disabled={isSigningOut}
                >
                  {isSigningOut ? "Déconnexion…" : "Se déconnecter"}
                </button>
              </div>
            )}
          </div>
        )}

        {!loading && !session && (
          <button
            type="button"
            className="appnav__btn appnav__btn--primary"
            onClick={() => navigate("/auth")}
            aria-label="Se connecter"
          >
            Se connecter
          </button>
        )}
      </div>

      {!loading && session && mobileNavOpen && (
        <div className="appnav__mobilePanel" id="appnav-mobile-panel" aria-label="Navigation mobile">
          <div className="appnav__mobilePanelHeader">
            <div className="appnav__mobilePanelTitle">Mon espace JobRadar</div>
            <div className="appnav__mobilePanelSub">{userLabel}</div>
          </div>

          <div className="appnav__mobileSection">
            <button
              type="button"
              className={"appnav__mobileItem " + (isActive("/") ? "is-active" : "")}
              onClick={() => onNavigate("/")}
            >
              Accueil
            </button>
            {jobradarItems.map(renderMobileItem)}
          </div>

          {isAdmin && (
            <div className="appnav__mobileSection">
              <div className="appnav__mobileSectionTitle">Admin</div>
              {adminItems.map((it) => (
                <button
                  key={it.path}
                  type="button"
                  className={"appnav__mobileItem " + (isActive(it.path) ? "is-active" : "")}
                  onClick={() => onNavigate(it.path)}
                >
                  {it.label}
                </button>
              ))}
            </div>
          )}

          <div className="appnav__mobileSection">
            <div className="appnav__mobileSectionTitle">Compte</div>
            {accountItems.map(renderMobileItem)}
            <button
              type="button"
              className="appnav__mobileItem appnav__mobileItem--danger"
              onClick={onSignOut}
              disabled={isSigningOut}
            >
              {isSigningOut ? "Déconnexion…" : "Se déconnecter"}
            </button>
          </div>

          {JOBRADAR_SOCIALS.length > 0 && (
            <div className="appnav__mobileSection appnav__mobileSocial">
              <div className="appnav__mobileSectionTitle">Suis JobRadar</div>
              <div className="appnav__mobileSocialRow">
                {JOBRADAR_SOCIALS.map((so) => (
                  <a key={so.label} className={`public-header__social public-header__social--${so.icon}`} href={so.href} target="_blank" rel="noreferrer">
                    <SocialIcon name={so.icon} />
                    <span>{so.label}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
