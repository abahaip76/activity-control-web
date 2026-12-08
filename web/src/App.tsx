import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthProvider'
import Layout from './components/Layout'
import { Loading } from './components/ui'
import ComingSoon from './pages/ComingSoon'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import MyTasksPage from './pages/MyTasksPage'
import NotLinkedPage from './pages/NotLinkedPage'
import AdminPage from './pages/AdminPage'
import { PersonnelDetailPage, PersonnelListPage } from './pages/PersonnelPage'
import RequestsPage from './pages/RequestsPage'
import { UnitDetailPage, UnitListPage } from './pages/UnitPages'
import ProjectDetailPage from './pages/ProjectDetailPage'
import ProjectListPage from './pages/ProjectListPage'
import TaskDetailPage from './pages/TaskDetailPage'

export default function App() {
  const { loading, session, me } = useAuth()
  if (loading) return <div className="p-8"><Loading /></div>
  if (!session) return <LoginPage />
  if (!me) return <NotLinkedPage />

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="my-tasks" element={<MyTasksPage />} />
          <Route path="projects" element={<ProjectListPage />} />
          <Route path="projects/:id" element={<ProjectDetailPage />} />
          <Route path="tasks/:id" element={<TaskDetailPage />} />
          <Route path="requests" element={<RequestsPage />} />
          <Route path="personnel" element={<PersonnelListPage />} />
          <Route path="personnel/:id" element={<PersonnelDetailPage />} />
          <Route path="division" element={<UnitListPage level="division" />} />
          <Route path="department" element={<UnitListPage level="department" />} />
          <Route path="units/:id" element={<UnitDetailPage />} />
          <Route path="admin" element={<AdminPage />} />
          <Route path="*" element={<ComingSoon title="Not found" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
