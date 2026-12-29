import Menu from './pages/customer/Menu.jsx'
import Admin from './pages/admin/Admin.jsx'

export default function App() {
  return window.location.pathname.startsWith('/admin') ? <Admin /> : <Menu />
}
