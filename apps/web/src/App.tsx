import { NavLink, Route, Routes } from 'react-router-dom'
import { CalendarCheck, FolderKanban, Home, ListOrdered, Shapes, Wallet, Package } from 'lucide-react'
import Dashboard from './pages/Dashboard'
import Areas from './pages/Areas'
import Priorities from './pages/Priorities'
import Finance from './pages/Finance'
import Projects from './pages/Projects'
import Board from './pages/Board'
import Routines from './pages/Routines'
import Inventory from './pages/Inventory'

const nav = [
  { to: '/', label: 'Resumen', icon: Home },
  { to: '/priorities', label: 'Prioridades', icon: ListOrdered },
  { to: '/areas', label: 'Áreas y metas', icon: Shapes },
  { to: '/finance', label: 'Finanzas', icon: Wallet },
  { to: '/projects', label: 'Proyectos', icon: FolderKanban },
  { to: '/routines', label: 'Rutinas', icon: CalendarCheck },
  { to: '/inventory', label: 'Inventario', icon: Package },
]

export default function App() {
  return (
    <div className="app">
      <nav className="sidebar">
        <div className="brand">untitled</div>
        {nav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => 'nav' + (isActive ? ' active' : '')}>
            <n.icon size={16} />
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
      <main className="main">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/priorities" element={<Priorities />} />
          <Route path="/areas" element={<Areas />} />
          <Route path="/finance/:tab?" element={<Finance />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/:id" element={<Board />} />
          <Route path="/routines" element={<Routines />} />
          <Route path="/inventory" element={<Inventory />} />
        </Routes>
      </main>
    </div>
  )
}
