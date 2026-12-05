/** Shown while a page's data loads: grey blocks in the page's shape (skeleton), never made-up numbers. */
export default function Loading() {
  return (
    <div className="skel" aria-busy="true" aria-live="polite">
      <span className="sr">Loading</span>
      <div className="sk" style={{ height: 14, width: 220 }} />
      <div className="sk" style={{ height: 52, width: "min(100%, 520px)" }} />
      <div className="sk" style={{ height: 16, width: "min(100%, 640px)" }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 12, marginTop: 12 }}>
        {[0, 1, 2, 3].map((i) => <div key={i} className="sk" style={{ height: 92 }} />)}
      </div>
      {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="sk" style={{ height: 48 }} />)}
    </div>
  );
}
