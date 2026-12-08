import { Card, PageHeader } from '../components/ui'

export default function ComingSoon({ title }: { title: string }) {
  return (
    <div>
      <PageHeader title={title} />
      <Card><p className="text-sm text-muted">This page does not exist.</p></Card>
    </div>
  )
}
