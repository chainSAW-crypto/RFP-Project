import { useRef, useState } from 'react';
import { UploadCloud, FileCheck2 } from 'lucide-react';

export default function DetailsStep({ onSubmit, pending }) {
  const [file, setFile] = useState(null);
  const [org, setOrg] = useState('');
  const [title, setTitle] = useState('');
  const [deadline, setDeadline] = useState('');
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef(null);

  function handleSubmit(e) {
    e.preventDefault();
    onSubmit({ org, title, deadline, file });
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="modal-body">
        <div className="callout">
          Upload the client RFP. You&apos;ll then place it in the shared OneDrive folder to run the compliance
          analysis, and paste the result back here for review.
        </div>

        <div className="form-row single">
          <div className="form-group">
            <label className="form-label">
              Client / Organisation Name <small>(required)</small>
            </label>
            <input
              className="form-input"
              value={org}
              onChange={(e) => setOrg(e.target.value)}
              placeholder="e.g. HDFC Bank"
            />
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Proposal Title</label>
            <input
              className="form-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. PAM Procurement RFP"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Deadline</label>
            <input
              className="form-input"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
            />
          </div>
        </div>

        <div className="form-row single">
          <div className="form-group">
            <label className="form-label">
              Upload RFP Document <small>(PDF, Word or Excel)</small>
            </label>
            <div
              className={`upload-zone${dragging ? ' drag' : ''}${file ? ' has-file' : ''}`}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                if (e.dataTransfer.files?.[0]) setFile(e.dataTransfer.files[0]);
              }}
            >
              {file ? (
                <>
                  <FileCheck2 size={30} color="var(--green)" />
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--green-txt)' }}>{file.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--green-txt)', marginTop: 4 }}>
                    {/\.xlsx$/i.test(file.name)
                      ? 'Will be converted to PDF automatically'
                      : 'File ready to upload'}
                  </div>
                </>
              ) : (
                <>
                  <UploadCloud size={32} color="var(--txt3)" />
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                    Drop RFP here or click to browse
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--txt3)' }}>Supports PDF, DOCX, XLSX · max 25MB</div>
                </>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              style={{ display: 'none' }}
              accept=".pdf,.doc,.docx,.xlsx"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </div>
        </div>
      </div>

      <div className="modal-ftr">
        <span style={{ fontSize: 10.5, color: 'var(--txt3) ' }}>Step 1 of 5 · Upload the client RFP</span>
        <button className="btn btn-primary btn-sm" type="submit" disabled={pending}>
          {pending ? 'Uploading…' : 'Upload & Continue'}
        </button>
      </div>
    </form>
  );
}
