import { NavLink } from 'react-router-dom';
import { HiChartBar, HiUpload } from 'react-icons/hi';

const FAB_PLUGINS_URL = 'https://www.fab.com/sellers/Ciji%20Games';
const DISCORD_URL = 'https://forums.unrealengine.com/t/sellers-community-discord/2040704/26';

interface NavbarProps {
  /** When false, show $ amounts; when true, show ** (masked). Default (false) = $ on. */
  privacyMask: boolean;
  onPrivacyMaskChange: (mask: boolean) => void;
  /** When true, hide the $ / ** amount switch (e.g. on Data Import page). */
  hideAmountSwitch?: boolean;
}

export default function Navbar({ privacyMask, onPrivacyMaskChange, hideAmountSwitch }: NavbarProps) {
  return (
    <nav className="navbar">
      <div className="navbar-inner">
        <div className="navbar-links">
          <NavLink
            to="/"
            end
            className={({ isActive }) => `navbar-link ${isActive ? 'navbar-link--active' : ''}`}
          >
            <HiChartBar className="navbar-link-icon" aria-hidden />
            <span>Analytics</span>
          </NavLink>
          <NavLink
            to="/data-import-settings"
            className={({ isActive }) => `navbar-link ${isActive ? 'navbar-link--active' : ''}`}
          >
            <HiUpload className="navbar-link-icon" aria-hidden />
            <span>Data Import</span>
          </NavLink>
        </div>
        <div className="navbar-right">
          <div className="navbar-external">
            <a
              href={FAB_PLUGINS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="navbar-link navbar-link--external"
              title="Ciji Games plugins on Fab"
            >
              <img src="/img/faviconV2.png" alt="" className="navbar-logo navbar-logo--invert" width={24} height={24} />
              <span>Ciji Games plugins</span>
            </a>
            <a
              href={DISCORD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="navbar-link navbar-link--external"
              title="Fab Seller Community"
            >
              <img src="/img/discord-icon-svgrepo-com.svg" alt="" className="navbar-logo" width={24} height={24} />
              <span>Fab Seller Community</span>
            </a>
          </div>
          {!hideAmountSwitch && (
            <div className="navbar-amount-switch" role="group" aria-label="Show or hide dollar amounts">
              <button
                type="button"
                className={`navbar-switch-option ${!privacyMask ? 'navbar-switch-option--active' : ''}`}
                onClick={() => onPrivacyMaskChange(false)}
                aria-pressed={!privacyMask}
                title="Show $ amounts"
              >
                $
              </button>
              <button
                type="button"
                className={`navbar-switch-option ${privacyMask ? 'navbar-switch-option--active' : ''}`}
                onClick={() => onPrivacyMaskChange(true)}
                aria-pressed={privacyMask}
                title="Hide $ amounts (show **)"
              >
                **
              </button>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
