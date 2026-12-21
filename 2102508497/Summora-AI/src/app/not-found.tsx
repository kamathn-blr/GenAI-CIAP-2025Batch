import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/brand/Logo';
import { ArrowLeft, Home } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background mesh-gradient-bg p-4 text-center">
      <div className="space-y-6 max-w-md mx-auto">
        <div className="flex justify-center">
          <Logo href="/" size="lg" />
        </div>

        <div className="space-y-2">
          <div className="text-7xl font-black bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-800 bg-clip-text text-transparent">
            404
          </div>
          <h1 className="text-2xl font-bold text-foreground">Page Not Found</h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            The page you are looking for doesn't exist or has been moved. Return to the dashboard to continue working with your documents.
          </p>
        </div>

        <div className="flex items-center justify-center gap-3 pt-2">
          <Link href="/dashboard">
            <Button size="sm" className="space-x-1.5 font-bold shadow-md shadow-purple-500/20">
              <Home className="h-4 w-4" />
              <span>Go to Dashboard</span>
            </Button>
          </Link>
          <Link href="/">
            <Button variant="outline" size="sm" className="space-x-1.5">
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Home</span>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
