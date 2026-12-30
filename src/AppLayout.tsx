import { Outlet } from "react-router-dom";
import AppNav from "./AppNav";
import PartnerReferralNotice from "./components/PartnerReferralNotice";
import RappelCanal from "./components/RappelCanal";
import SiteFooter from "./components/SiteFooter";
import "./AppLayout.css";

export default function AppLayout() {
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-container">
          <AppNav />
        </div>
      </header>

      <div className="app-container">
        <main className="app-main">
          <PartnerReferralNotice compact />
          <RappelCanal etape>
            <Outlet />
          </RappelCanal>
        </main>
      </div>

      <SiteFooter />
    </div>
  );
}
