import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthProvider'
import Layout from './components/Layout'
import { Loading } from './components/ui'
import ComingSoon from './pages/ComingSoon'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import MyTasksPage from './pages/MyTasksPage'
import NotLinkedPage from './pages/NotLinkedPage'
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
          <Route path="requests" element={<ComingSoon title="Requests & Time" />} />
          <Route path="personnel" element={<ComingSoon title="Personnel" />} />
          <Route path="division" element={<ComingSoon title="Division" />} />
          <Route path="department" element={<ComingSoon title="Department" />} />
          <Route path="admin" element={<ComingSoon title="Administration" />} />
          <Route path="*" element={<ComingSoon title="Not found" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
