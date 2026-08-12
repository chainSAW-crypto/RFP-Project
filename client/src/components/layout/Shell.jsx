import Topbar from './Topbar';
import Sidebar from './Sidebar';

export default function Shell({ children }) {
  return (
    <div className="shell">
      <Topbar />
      <div className="body">
        <Sidebar />
        <div className="main">{children}</div>
      </div>
    </div>
  );
}
