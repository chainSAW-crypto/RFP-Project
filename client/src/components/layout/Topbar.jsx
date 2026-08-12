import { Shield, Bell, HelpCircle } from 'lucide-react';

export default function Topbar() {
  return (
    <div className="topbar">
      <div className="topbar-l">
        <Shield size={20} color="#fff" />
        <span className="topbar-brand">AI Proposal Response Automation</span>
        <span className="topbar-sub">Sectona · Enterprise</span>
      </div>
      <div className="topbar-r">
        <span className="topbar-icon"><Bell size={17} color="rgba(255,255,255,.6)" /></span>
        <span className="topbar-icon"><HelpCircle size={17} color="rgba(255,255,255,.6)" /></span>
        <div className="av">SH</div>
      </div>
    </div>
  );
}
