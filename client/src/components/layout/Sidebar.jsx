import { NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, CheckSquare, Flag, Library, HelpCircle, Settings } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

/**
 * Labels are wrapped rather than left as bare text nodes so the sidebar can
 * collapse to icons on a narrow screen (see the media query in global.css).
 * `title` carries the label once it's hidden.
 */
function NavItem({ to, end, icon, label }) {
  return (
    <NavLink to={to} end={end} title={label} className={({ isActive }) => `ni${isActive ? ' ac' : ''}`}>
      {icon}
      <span className="ni-label">{label}</span>
    </NavLink>
  );
}

function DisabledNavItem({ icon, label, hint, tag, onClick }) {
  return (
    // A button rather than a div, so it's reachable by keyboard and announces
    // itself as unavailable instead of looking exactly like a live link.
    <button type="button" className="ni ni-disabled" aria-disabled="true" title={hint} onClick={onClick}>
      {icon}
      <span className="ni-label">{label}</span>
      {tag && <span className="ni-tag">{tag}</span>}
    </button>
  );
}

export default function Sidebar() {
  const showToast = useToast();
  // localStorage is read during render, so without a value that changes on
  // navigation the link would keep pointing at whichever proposal was open
  // when this last re-rendered.
  useLocation();
  const lastProposalId = localStorage.getItem('lastProposalId');

  return (
    <div className="sidebar">
      <div className="sb-head">
        <div className="sb-product">Proposal Automation</div>
        <div className="sb-env">Sectona · Sales Ops</div>
      </div>

      <NavItem to="/" end icon={<LayoutDashboard size={15} />} label="Dashboard" />

      {lastProposalId ? (
        <NavItem
          to={`/proposals/${lastProposalId}/compliance`}
          icon={<CheckSquare size={15} />}
          label="Compliance Review"
        />
      ) : (
        <DisabledNavItem
          icon={<CheckSquare size={15} />}
          label="Compliance Review"
          hint="Open a proposal from the Dashboard first"
          onClick={() => showToast('Open a proposal from the Dashboard first')}
        />
      )}

      <NavItem to="/flags" icon={<Flag size={15} />} label="Flag Queue" />

      <div className="ns">Knowledge</div>
      <NavItem to="/master-proposals" icon={<Library size={15} />} label="Master Proposals" />
      <NavItem to="/qa" icon={<HelpCircle size={15} />} label="Fine-Tuning Q&A" />

      <div className="ns">Admin</div>
      {/* Nothing behind this yet. It used to look and hover exactly like a live
          nav item and do nothing at all when clicked. */}
      <DisabledNavItem
        icon={<Settings size={15} />}
        label="Settings"
        tag="Soon"
        hint="Not available yet"
        onClick={() => showToast('Settings aren’t available yet')}
      />

      <div className="sb-bot">
        <div className="sb-bot-label">Sectona Specs v5.4</div>
        <div className="sb-active-pill">Active · knowledge sources live</div>
      </div>
    </div>
  );
}
