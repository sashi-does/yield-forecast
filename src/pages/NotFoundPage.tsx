import { Compass } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/ui/States'

export function NotFoundPage() {
  return (
    <EmptyState
      icon={Compass}
      title="Page not found"
      description="The page you're looking for doesn't exist or has moved."
      action={
        <Link to="/" className="text-sm font-medium text-brand-ink hover:underline">
          Back to dashboard
        </Link>
      }
      className="min-h-[50vh]"
    />
  )
}
