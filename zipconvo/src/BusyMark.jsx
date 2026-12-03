export default function BusyMark({ label = '' }) {
  return (
    <div className="busy-mark">
      <span className="busy-mark-spin" aria-hidden="true" />
      {label ? <span>{label}</span> : null}
    </div>
  )
}
