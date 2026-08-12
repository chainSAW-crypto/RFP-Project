import { FileCheck2 } from 'lucide-react';

export default function DoneStep({ proposal, result, onOpen }) {
  const mustReview = (proposal.sections || []).filter((s) => s.reviewFlag === 'Must Review').length;

  return (
    <>
      <div className="modal-body">
        <div className="callout success">
          <FileCheck2 size={16} />
          <div>
            Imported <strong>{result?.imported ?? proposal.sections?.length ?? 0}</strong> requirements
            {mustReview > 0 && <> — {mustReview} flagged as must review</>}.
          </div>
        </div>

        {!!result?.skipped && (
          <div className="callout warn">
            {result.skipped} row{result.skipped === 1 ? '' : 's'} could not be read and{' '}
            {result.skipped === 1 ? 'was' : 'were'} skipped.
          </div>
        )}

        <div style={{ fontSize: 11.5, color: 'var(--txt2)', lineHeight: 1.65 }}>
          Next, review each requirement: adjust the compliance verdict, edit the wording, merge related
          requirements, and remove anything that doesn&apos;t apply. When you&apos;re happy, export the
          finished sheet as .xlsx.
        </div>
      </div>

      <div className="modal-ftr">
        <span style={{ fontSize: 10.5, color: 'var(--txt3)' }}>Step 5 of 5 · Ready for review</span>
        <button className="btn btn-primary btn-sm" onClick={onOpen}>
          Open compliance review
        </button>
      </div>
    </>
  );
}
