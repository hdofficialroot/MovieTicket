import { Link, NavLink, Outlet, useNavigate } from "react-router";

import { signOut } from "@/lib/api";
import { useSession } from "@/lib/use-session";

/** Header, navigation and page frame. The seat picker is the one page without it. */
export default function AppShell() {
  const session = useSession();
  const navigate = useNavigate();
  const isAdmin = session?.role === "admin";

  return (
    <div className="shell">
      <header className="shell__header">
        <Link className="shell__brand" to="/">Sightline</Link>

        <nav className="shell__nav">
          <NavLink to="/" end>Movies</NavLink>
          {session && <NavLink to="/bookings">My tickets</NavLink>}
          {(isAdmin || session?.role === "manager") && (
            <>
              <NavLink to="/manage" end>Shows</NavLink>
              <NavLink to="/manage/theatres">Theatres</NavLink>
              <NavLink to="/manage/check-in">Check-in</NavLink>
            </>
          )}
          {isAdmin && <NavLink to="/manage/movies">Catalogue</NavLink>}
        </nav>

        <div className="shell__user">
          {session
            ? (
                <>
                  <span className="shell__name">{session.name}</span>
                  <button
                    type="button"
                    className="button"
                    onClick={async () => {
                      await signOut();
                      navigate("/", { replace: true });
                    }}
                  >
                    Sign out
                  </button>
                </>
              )
            : <Link className="button button--primary" to="/login">Sign in</Link>}
        </div>
      </header>

      <main className="shell__main"><Outlet /></main>
    </div>
  );
}
