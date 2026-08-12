import { NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, CheckSquare, Flag, Library, HelpCircle, Settings } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

function ProposalScopedLink({ lastProposalId, suffix, icon, label, showToast }) {
  if (!lastProposalId) {
    return (
      <div
        className="ni"
        style={{ color: 'rgba(255,255,255,.25)', cursor: 'not-allowed' }}
        onClick={() => showToast('Open a proposal from the Dashboard first')}
      >
        {icon}{label}
      </div>
    );
  }
  return (
    <NavLink to={`/proposals/${lastProposalId}/${suffix}`} className={({ isActive }) => `ni${isActive ? ' ac' : ''}`}>
      {icon}{label}
    </NavLink>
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

      <NavLink to="/" end className={({ isActive }) => `ni${isActive ? ' ac' : ''}`}>
        <LayoutDashboard size={15} />Dashboard
      </NavLink>
      <ProposalScopedLink
        lastProposalId={lastProposalId}
        suffix="compliance"
        icon={<CheckSquare size={15} />}
        label="Compliance Review"
        showToast={showToast}
      />
      <NavLink to="/flags" className={({ isActive }) => `ni${isActive ? ' ac' : ''}`}>
        <Flag size={15} />Flag Queue
      </NavLink>

      <div className="ns">Knowledge</div>
      <NavLink to="/master-proposals" className={({ isActive }) => `ni${isActive ? ' ac' : ''}`}>
        <Library size={15} />Master Proposals
      </NavLink>
      <NavLink to="/qa" className={({ isActive }) => `ni${isActive ? ' ac' : ''}`}>
        <HelpCircle size={15} />Fine-Tuning Q&amp;A
      </NavLink>

      <div className="ns">Admin</div>
      <div className="ni"><Settings size={15} />Settings</div>

      <div className="sb-bot">
        <div className="sb-bot-label">Sectona Specs v5.4</div>
        <div className="sb-active-pill">Active · knowledge sources live</div>
      </div>
    </div>
  );
}
