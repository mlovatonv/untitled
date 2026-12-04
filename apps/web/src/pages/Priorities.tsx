import { PriorityList } from '../tasks'

export default function Priorities() {
  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <div className="page-head">
        <h1>Prioridades</h1>
        <span className="muted small">Lista global: arrastra para ordenar, sin importar categoría o proyecto.</span>
      </div>
      <div className="panel">
        <PriorityList />
      </div>
    </div>
  )
}
